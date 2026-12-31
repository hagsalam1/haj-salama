export default [
  {
    files: ["*.js"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "script",
      globals: {
        window: "readonly", document: "readonly", navigator: "readonly", localStorage: "readonly",
        indexedDB: "readonly", caches: "readonly", fetch: "readonly", console: "readonly",
        setTimeout: "readonly", clearTimeout: "readonly", setInterval: "readonly", clearInterval: "readonly",
        requestAnimationFrame: "readonly", cancelAnimationFrame: "readonly", performance: "readonly",
        URL: "readonly", URLSearchParams: "readonly", Blob: "readonly", FileReader: "readonly", Event: "readonly", CustomEvent: "readonly",
        Promise: "readonly", Map: "readonly", Set: "readonly", WeakMap: "readonly", WeakSet: "readonly", Symbol: "readonly",
        TextEncoder: "readonly", TextDecoder: "readonly", DataView: "readonly", Uint8Array: "readonly",
        Uint16Array: "readonly", Uint32Array: "readonly", Int32Array: "readonly", Float64Array: "readonly",
        ArrayBuffer: "readonly", Atomics: "readonly", btoa: "readonly", atob: "readonly", structuredClone: "readonly",
        self: "readonly", globalThis: "readonly", location: "readonly", history: "readonly", screen: "readonly",
        alert: "readonly", confirm: "readonly", prompt: "readonly", crypto: "readonly", isFinite: "readonly",
        isNaN: "readonly", parseInt: "readonly", parseFloat: "readonly", encodeURIComponent: "readonly",
        decodeURIComponent: "readonly", Notification: "readonly", ServiceWorker: "readonly", Worker: "readonly",
        CompressionStream: "readonly", DecompressionStream: "readonly", Response: "readonly", Request: "readonly",
        Headers: "readonly", AbortController: "readonly", Intl: "readonly", matchMedia: "readonly",
        getComputedStyle: "readonly", MutationObserver: "readonly", IntersectionObserver: "readonly",
        ResizeObserver: "readonly", DOMParser: "readonly", XMLHttpRequest: "readonly", Image: "readonly",
        Audio: "readonly", File: "readonly", FormData: "readonly", DataTransfer: "readonly", ClipboardItem: "readonly",
        importScripts: "readonly", skipWaiting: "readonly", clients: "readonly", registration: "readonly",
        IDBKeyRange: "readonly", queueMicrotask: "readonly", process: "readonly",
        module: "writable", require: "readonly", exports: "writable", Buffer: "readonly", global: "readonly",
        __dirname: "readonly", describe: "readonly", it: "readonly", expect: "readonly", jest: "readonly",
        beforeEach: "readonly", afterEach: "readonly", test: "readonly", assert: "readonly"
      }
    },
    rules: {
      "no-undef": "error",
      "no-dupe-keys": "error",
      "no-dupe-args": "error",
      "no-duplicate-case": "error",
      "no-unreachable": "error",
      "no-func-assign": "error",
      "no-redeclare": "error",
      "no-cond-assign": "warn",
      "no-self-assign": "error",
      "no-sparse-arrays": "warn",
      "no-unsafe-negation": "error",
      "use-isnan": "error",
      "valid-typeof": "error",
      "no-const-assign": "error",
      "no-empty-pattern": "warn",
      "no-fallthrough": "error",
      "no-unused-vars": ["warn", { "args": "none", "vars": "local", "caughtErrors": "none" }]
    }
  }
];
