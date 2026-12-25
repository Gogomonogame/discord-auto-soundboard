const { EndBehaviorType } = require("@discordjs/voice");
const prism = require("prism-media");

function findTrigger(text, triggers, minMatchLength = 3) {
  if (!text || text.length < minMatchLength) return null;

  for (const [phrase, fileName] of Object.entries(triggers || {})) {
    if (text.includes(phrase.toLowerCase())) {
      return fileName;
    }
  }
  return null;
}

function attachVoiceListener(connection, sttWorker, soundPlayer, config, botUserId) {
  const receiver = connection.receiver;
  const activeUsers = new Set();

  receiver.speaking.on("start", (userId) => {
    if (config.ignoreBotSelfAudio && botUserId && userId === botUserId) return;
    if (activeUsers.has(userId)) return;
    activeUsers.add(userId);

    const opusStream = receiver.subscribe(userId, {
      end: { behavior: EndBehaviorType.AfterSilence, duration: 500 },
    });

    const decoder = new prism.opus.Decoder({
      frameSize: 960,
      channels: 2,
      rate: 48000,
    });

    const ffmpeg = new prism.FFmpeg({
      args: [
        "-loglevel", "0",
        "-f", "s16le",
        "-ar", "48000",
        "-ac", "2",
        "-i", "pipe:0",
        "-f", "s16le",
        "-ar", "16000",
        "-ac", "1",
      ],
    });

    const chunks = [];
    let finished = false;

    const cleanup = () => {
      if (finished) return;
      finished = true;
      activeUsers.delete(userId);
      try { opusStream.destroy(); } catch {}
      try { decoder.destroy(); } catch {}
      try { ffmpeg.destroy(); } catch {}
    };

    opusStream.on("error", (err) => {
      console.error(`[VoiceListener] Opus error (${userId}):`, err.message);
      cleanup();
    });

    decoder.on("error", (err) => {
      console.error(`[VoiceListener] Decoder error (${userId}):`, err.message);
      cleanup();
    });

    ffmpeg.on("error", (err) => {
      console.error(`[VoiceListener] FFmpeg error (${userId}):`, err.message);
      cleanup();
    });

    const pcmStream = opusStream.pipe(decoder).pipe(ffmpeg);
    pcmStream.on("data", (chunk) => chunks.push(chunk));

    pcmStream.on("end", () => {
      const pcm = Buffer.concat(chunks);
      cleanup();

      // ~0.25s моно 16kHz 16-bit PCM — відсікає дрібні кліки/шум
      if (pcm.length < 8000) return;

      const text = sttWorker.recognize(pcm);
      if (!text) return;

      console.log(`[STT:${sttWorker.lang}] ${userId}: "${text}"`);
      const fileName = findTrigger(text, config.triggers, config.minMatchLength);
      if (fileName) {
        soundPlayer.enqueue(fileName, userId);
      }
    });

    pcmStream.on("close", cleanup);
  });
}

module.exports = { attachVoiceListener };