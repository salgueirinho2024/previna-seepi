// Carregado exclusivamente pelo servidor Next do teste local.
if (process.env.EPI_INTEGRATION_TEST !== "true") throw new Error("Stub permitido apenas no teste local.");
const registered = new Set(["demo-enroll-1", "a0123456789bcdefa0123456789bcdef", "demo-old-receipt"]);
const liveFetch = globalThis.fetch;
globalThis.fetch = async function (input, ...args) {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.hostname !== "api.faceio.net") return liveFetch(input, ...args);
  if (url.searchParams.get("key") !== "fake-api-key") return Response.json({ status: 401 }, { status: 401 });
  const id = url.searchParams.get("fid");
  if (url.pathname === "/checkfacialid") return Response.json({ status: 200, valid: registered.has(id) });
  if (url.pathname === "/deletefacialid") return Response.json({ status: 200, payload: registered.delete(id) });
  return Response.json({ status: 404 }, { status: 404 });
};
