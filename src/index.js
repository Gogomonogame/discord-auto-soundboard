require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { Client, GatewayIntentBits } = require("discord.js");
const {
  joinVoiceChannel,
  entersState,
  VoiceConnectionStatus,
} = require("@discordjs/voice");
const SoundPlayer = require("./soundPlayer");
const SttWorker = require("./sttWorker");
const { attachVoiceListener } = require("./voiceListener");
const { loadConfig, saveConfig } = require("./configStore");

const config = loadConfig();
const soundsDir = path.resolve("sounds");

const modelPath = process.env.STT_MODEL_PATH || process.env.STT_MODEL_UK_PATH;
const modelLang = process.env.STT_LANG || "uk";
const sttWorker = new SttWorker(modelPath, modelLang);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.on("error", (err) => {
  console.error("[DiscordClient] error:", err);
});

process.on("unhandledRejection", (reason) => {
  console.error("[Process] unhandledRejection:", reason);
});

process.on("uncaughtException", (err) => {
  console.error("[Process] uncaughtException:", err);
});

let activeConnection = null;
let activeChannelName = null;
let activeSoundPlayer = null;
let manualDisconnect = false;

function cleanupConnection() {
  if (!activeConnection) return;
  manualDisconnect = true;
  try {
    activeConnection.destroy();
  } catch (err) {
    console.error("[Voice] destroy error:", err);
  }
  activeConnection = null;
  activeChannelName = null;
  activeSoundPlayer = null;
}

async function joinMemberChannel(member, replyFn) {
  const channel = member?.voice?.channel;
  if (!channel) {
    return replyFn("Спочатку зайди у голосовий канал.");
  }

  cleanupConnection();
  manualDisconnect = false;

  const connection = joinVoiceChannel({
    channelId: channel.id,
    guildId: channel.guild.id,
    adapterCreator: channel.guild.voiceAdapterCreator,
    selfDeaf: false,
  });

  activeConnection = connection;
  activeChannelName = channel.name;

  connection.on("stateChange", (oldState, newState) => {
    console.log(`[Voice] ${oldState.status} -> ${newState.status}`);
  });

  connection.on("error", (err) => {
    console.error("[Voice] connection error:", err);
  });

  connection.on(VoiceConnectionStatus.Disconnected, async () => {
    if (manualDisconnect) return;

    try {
      await Promise.race([
        entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
        entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
      ]);
    } catch {
      console.warn("[Voice] Disconnected permanently, destroying connection.");
      cleanupConnection();
    }
  });

  try {
    await entersState(connection, VoiceConnectionStatus.Ready, 15_000);
  } catch (err) {
    console.error("[Voice] Failed to become Ready:", err);
    cleanupConnection();
    return replyFn("Не зміг стабільно підняти голос (таймаут або обрив).");
  }

  const soundPlayer = new SoundPlayer(soundsDir, config);
  soundPlayer.attachToConnection(connection);
  activeSoundPlayer = soundPlayer;

  attachVoiceListener(connection, sttWorker, soundPlayer, config, client.user?.id);

  return replyFn(`Зайшов у **${channel.name}** і слухаю (${modelLang}).`);
}

client.once("clientReady", () => {
  console.log(`[Bot] Logged in as ${client.user.tag}`);
});

client.on("messageCreate", async (message) => {
  if (message.author.bot || !message.guild) return;

  if (message.content === "!join") {
    await joinMemberChannel(message.member, (text) => message.reply(text));
  }

  if (message.content === "!leave") {
    if (!activeConnection) {
      return message.reply("Я зараз не в голосовому каналі.");
    }
    cleanupConnection();
    await message.reply("Вийшов з голосового каналу.");
  }
});

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === "join") {
    await joinMemberChannel(interaction.member, (text) => interaction.reply(text));
    return;
  }

  if (interaction.commandName === "leave") {
    if (!activeConnection) {
      return interaction.reply({ content: "Я зараз не в голосовому каналі.", ephemeral: true });
    }
    cleanupConnection();
    return interaction.reply("Вийшов з голосового каналу.");
  }

  if (interaction.commandName === "status") {
    const volPct = Math.round((config.volume ?? 0.6) * 100);
    const globalCd = config.cooldownSeconds ?? 8;
    const userCd = config.perUserCooldownSeconds ?? 15;
    const busy = activeSoundPlayer?.isBusy?.() ? "так" : "ні";

    return interaction.reply(
      [
        `Канал: **${activeChannelName || "не підключений"}**`,
        `Мова STT: **${modelLang}**`,
        `Гучність: **${volPct}%**`,
        `Кулдауни: глобальний **${globalCd}с**, на користувача **${userCd}с**`,
        `Плеєр зайнятий: **${busy}**`,
      ].join("\n")
    );
  }

  if (interaction.commandName === "triggers") {
    const entries = Object.entries(config.triggers || {});
    if (entries.length === 0) {
      return interaction.reply({ content: "Тригерів поки немає.", ephemeral: true });
    }
    const list = entries.map(([phrase, file]) => `• \`${phrase}\` → \`${file}\``).join("\n");
    return interaction.reply({ content: list.slice(0, 1900), ephemeral: true });
  }

  if (interaction.commandName === "volume") {
    const percent = interaction.options.getInteger("percent", true);
    config.volume = Number((percent / 100).toFixed(2));
    saveConfig(config);
    return interaction.reply(`Гучність встановлено на **${percent}%** і збережено.`);
  }

  if (interaction.commandName === "cooldown") {
    const globalSec = interaction.options.getInteger("global", true);
    const perUserSec = interaction.options.getInteger("per_user");

    config.cooldownSeconds = globalSec;
    if (perUserSec !== null && perUserSec !== undefined) {
      config.perUserCooldownSeconds = perUserSec;
    }
    saveConfig(config);

    return interaction.reply(
      `Затримки оновлено: глобальна **${globalSec}с**, на користувача **${config.perUserCooldownSeconds ?? 15}с**.`
    );
  }

  if (interaction.commandName === "play") {
    if (!activeConnection || !activeSoundPlayer) {
      return interaction.reply({ content: "Спочатку закинь бота в канал через `/join`.", ephemeral: true });
    }
    const file = path.basename(interaction.options.getString("file", true));
    const fullPath = path.join(soundsDir, file);
    if (!fs.existsSync(fullPath)) {
      return interaction.reply({ content: `Файл \`${file}\` не знайдено в \`sounds/\`.`, ephemeral: true });
    }

    activeSoundPlayer.queue.push(fullPath);
    if (!activeSoundPlayer.isPlaying) {
      activeSoundPlayer.playNext();
    }
    return interaction.reply({ content: `Запустив \`${file}\`.`, ephemeral: true });
  }
});

client.login(process.env.DISCORD_TOKEN);