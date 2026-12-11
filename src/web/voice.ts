import { insertTranscript } from "../core/voice.ts";
import { keyName, registerCommands } from "./commandRegistry.ts";
import type { AppContext } from "./context.ts";
import onnxRuntimeWasm from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import onnxRuntimeModule from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";

const model = "onnx-community/whisper-base.en";
const key = "Mod-Shift-Space";

type Transcriber = (audio: Float32Array) => Promise<{ text: string }>;
let transcriber: Promise<Transcriber> | undefined;
let dictating = false;

export const isDictating = () => dictating;

/** Push-to-talk: hold Ctrl+Shift+Space (or click Dictate to start and stop), and Whisper types what you said. */
export function setupVoice(context: AppContext): void {
  const status = Object.assign(document.createElement("span"), { className: "status-text" });
  document.getElementById("statusbar")!.prepend(status);
  let recorder: MediaRecorder | undefined;
  let keyHeld = false;

  async function start() {
    dictating = true;
    status.textContent = "Listening…";
    void loadTranscriber(status);
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!dictating) return stream.getTracks().forEach((track) => track.stop());
    const chunks: Blob[] = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      void transcribe(new Blob(chunks));
    };
    recorder.start();
  }

  function stop() {
    dictating = false;
    recorder?.stop();
    recorder = undefined;
    if (status.textContent === "Listening…") status.textContent = "";
  }

  async function transcribe(recording: Blob) {
    status.textContent = "Transcribing…";
    try {
      const { text } = await (await loadTranscriber(status))(await decode(recording));
      context.runCoreCommand(insertTranscript(text));
      status.textContent = "";
    } catch (error) {
      fail(error);
    }
  }

  function fail(error: unknown) {
    dictating = false;
    status.textContent = `Dictation failed: ${error instanceof Error ? error.message : String(error)}`;
  }

  function toggle() {
    const result = dictating ? Promise.resolve(stop()) : start();
    result.catch(fail);
  }

  registerCommands({ id: "dictate", label: "Dictate (hold)", group: "Insert", key, run: () => (toggle(), true) });

  window.addEventListener(
    "keydown",
    (event) => {
      if (keyName(event) !== key) return;
      if (event.repeat) {
        event.preventDefault();
        event.stopImmediatePropagation();
      } else keyHeld = !dictating;
    },
    true,
  );
  window.addEventListener(
    "keyup",
    (event) => {
      if (!keyHeld || !["Space", "ControlLeft", "ControlRight", "ShiftLeft", "ShiftRight"].includes(event.code)) return;
      keyHeld = false;
      if (dictating) toggle();
    },
    true,
  );
}

function loadTranscriber(status: HTMLElement): Promise<Transcriber> {
  transcriber ??= import("@huggingface/transformers").then(({ env, pipeline }) => {
    // Use the bundled ONNX runtime rather than downloading it from a CDN.
    env.backends.onnx.wasm!.wasmPaths = { wasm: onnxRuntimeWasm, mjs: onnxRuntimeModule };
    return pipeline("automatic-speech-recognition", model, {
      dtype: "q8",
      progress_callback: (progress) => {
        if (progress.status === "progress" && !dictating) {
          status.textContent = `Downloading speech model… ${Math.round(progress.progress)}%`;
        }
      },
    }) as unknown as Promise<Transcriber>;
  });
  transcriber.catch(() => (transcriber = undefined));
  return transcriber;
}

/** Whisper wants 16 kHz mono samples. */
async function decode(recording: Blob): Promise<Float32Array> {
  const audio = new AudioContext({ sampleRate: 16000 });
  try {
    return (await audio.decodeAudioData(await recording.arrayBuffer())).getChannelData(0);
  } finally {
    void audio.close();
  }
}
