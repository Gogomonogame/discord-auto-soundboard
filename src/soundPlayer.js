const fs = require("fs");
const path = require("path");
const { createAudioPlayer, createAudioResource, AudioPlayerStatus } = require("@discordjs/voice");

class SoundPlayer {
  constructor(soundsDir, config) {
    this.soundsDir = soundsDir;
    this.config = config;
    this.player = createAudioPlayer();
    this.queue = [];
    this.isPlaying = false;
    this.lastGlobalPlay = 0;
    this.lastUserPlay = new Map();

    this.player.on(AudioPlayerStatus.Idle, () => {
      this.isPlaying = false;
      this.playNext();
    });

    this.player.on("error", (err) => {
      console.error("[SoundPlayer] Audio error:", err.message);
      this.isPlaying = false;
      this.playNext();
    });
  }

  attachToConnection(connection) {
    connection.subscribe(this.player);
  }

  canPlay(userId) {
    const now = Date.now();
    const globalCd = (this.config.cooldownSeconds || 8) * 1000;
    const userCd = (this.config.perUserCooldownSeconds || 15) * 1000;

    if (now - this.lastGlobalPlay < globalCd) return false;
    const prevUser = this.lastUserPlay.get(userId) || 0;
    if (now - prevUser < userCd) return false;

    return true;
  }

  enqueue(fileName, userId) {
    if (!this.canPlay(userId)) return;

    const fullPath = path.join(this.soundsDir, fileName);
    if (!fs.existsSync(fullPath)) {
      console.warn(`[SoundPlayer] Missing sound file: ${fullPath}`);
      return;
    }

    const now = Date.now();
    this.lastGlobalPlay = now;
    this.lastUserPlay.set(userId, now);

    this.queue.push(fullPath);
    if (!this.isPlaying) {
      this.playNext();
    }
  }

  playNext() {
    const nextFile = this.queue.shift();
    if (!nextFile) return;

    this.isPlaying = true;
    try {
      const resource = createAudioResource(nextFile, { inlineVolume: true });
      if (resource.volume) {
        resource.volume.setVolume(this.config.volume ?? 0.6);
      }
      this.player.play(resource);
    } catch (err) {
      console.error("[SoundPlayer] Failed to play:", err.message);
      this.isPlaying = false;
      this.playNext();
    }
  }
  isBusy() {
    return (
      this.isPlaying ||
      this.queue.length > 0 ||
      this.player.state.status === AudioPlayerStatus.Playing ||
      this.player.state.status === AudioPlayerStatus.Buffering
    );
  }

  enqueue(fileName, userId) {
    if (this.isBusy()) return;
    if (!this.canPlay(userId)) return;

    const fullPath = path.join(this.soundsDir, fileName);
    if (!fs.existsSync(fullPath)) {
      console.warn(`[SoundPlayer] Missing sound file: ${fullPath}`);
      return;
    }

    const now = Date.now();
    this.lastGlobalPlay = now;
    this.lastUserPlay.set(userId, now);

    this.queue = [fullPath];
    this.playNext();
  }
}

module.exports = SoundPlayer;