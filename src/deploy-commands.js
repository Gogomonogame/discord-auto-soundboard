require("dotenv").config();
const { REST, Routes, SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");

const commands = [
  new SlashCommandBuilder()
    .setName("join")
    .setDescription("Зайти у твій голосовий канал і почати слухати"),

  new SlashCommandBuilder()
    .setName("leave")
    .setDescription("Вийти з голосового каналу"),

  new SlashCommandBuilder()
    .setName("status")
    .setDescription("Показати поточні налаштування та стан бота"),

  new SlashCommandBuilder()
    .setName("triggers")
    .setDescription("Показати список тригерів і звукових файлів"),

  new SlashCommandBuilder()
    .setName("volume")
    .setDescription("Змінити гучність саундпаду")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addIntegerOption((opt) =>
      opt
        .setName("percent")
        .setDescription("Гучність у % (0 - 200, за замовчуванням 60)")
        .setMinValue(0)
        .setMaxValue(200)
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("cooldown")
    .setDescription("Налаштувати затримки між звуками")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addIntegerOption((opt) =>
      opt
        .setName("global")
        .setDescription("Затримка між будь-якими звуками бота (сек)")
        .setMinValue(0)
        .setMaxValue(3600)
        .setRequired(true)
    )
    .addIntegerOption((opt) =>
      opt
        .setName("per_user")
        .setDescription("Затримка для одного користувача (сек)")
        .setMinValue(0)
        .setMaxValue(3600)
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("play")
    .setDescription("Протестувати звук із папки sounds/")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((opt) =>
      opt
        .setName("file")
        .setDescription("Назва файлу, наприклад abonent.mp3")
        .setRequired(true)
    ),
].map((cmd) => cmd.toJSON());

const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);

(async () => {
  const clientId = process.env.DISCORD_CLIENT_ID;
  const guildId = process.env.DISCORD_GUILD_ID;

  if (!clientId) {
    throw new Error("Не задано DISCORD_CLIENT_ID у .env");
  }

  if (guildId) {
    await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: commands });
    console.log(`[Slash] Зареєстровано ${commands.length} guild-команд для ${guildId}`);
  } else {
    await rest.put(Routes.applicationCommands(clientId), { body: commands });
    console.log(`[Slash] Зареєстровано ${commands.length} глобальних команд`);
  }
})();