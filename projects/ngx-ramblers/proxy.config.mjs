const backend = "localhost:5001";

const isBackendDown = error => error?.code === "ECONNREFUSED" || (error?.errors || []).some(inner => inner?.code === "ECONNREFUSED");

const respondQuietly = response => {
  if (response && "req" in response) {
    if (!response.headersSent && !response.writableEnded) {
      response.writeHead(503, {"Content-Type": "text/plain"}).end("Backend is starting");
    }
  } else {
    response?.destroy?.();
  }
};

const quietWhileBackendStarts = proxy => {
  const emit = proxy.emit.bind(proxy);
  proxy.emit = (event, ...args) => {
    if (event === "error" && isBackendDown(args[0])) {
      respondQuietly(args[2]);
      return true;
    } else {
      return emit(event, ...args);
    }
  };
};

const route = (protocol, extra = {}) => ({
  target: `${protocol}://${backend}`,
  secure: false,
  changeOrigin: true,
  configure: quietWhileBackendStarts,
  ...extra
});

export default {
  "/manifest.webmanifest": route("http"),
  "/api": route("http", {ws: true}),
  "/ws": route("ws", {ws: true}),
  "/reports/site": route("http")
};
