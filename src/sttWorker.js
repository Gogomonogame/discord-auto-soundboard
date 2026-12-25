const fs = require("fs");
const vosk = require("vosk");

class SttWorker {
  constructor(modelPath, lang = "uk", sampleRate = 16000) {
    if (!modelPath || !fs.existsSync(modelPath)) {
      throw new Error(`Invalid or missing Vosk model path: "${modelPath}"`);
    }

    vosk.setLogLevel(-1);
    this.lang = lang;
    this.sampleRate = sampleRate;
    this.model = new vosk.Model(modelPath);
    this.recognizer = new vosk.Recognizer({
      model: this.model,
      sampleRate: this.sampleRate,
    });
  }

  recognize(pcmBuffer) {
    if (!pcmBuffer || pcmBuffer.length === 0) return "";

    // AcceptWaveform приймає чанк і повертає true, коли є готовий результат
    this.recognizer.acceptWaveform(pcmBuffer);
    const finalRes = this.recognizer.finalResult();

    // Після finalResult скидаємо стан розпізнавача через новий інстанс лише за потреби,
    // але для коротких реплік finalResult() достатньо; якщо почне «злипати» контекст — розкоментуй reset()
    if (typeof this.recognizer.reset === "function") {
      this.recognizer.reset();
    }

    return (finalRes && finalRes.text ? finalRes.text : "")
      .trim()
      .toLowerCase();
  }

  dispose() {
    try {
      this.recognizer?.free();
    } catch {}
    try {
      this.model?.free();
    } catch {}
  }
}

module.exports = SttWorker;