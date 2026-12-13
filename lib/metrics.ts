export function metrics(
  rows: {
    kind: string;
    quality: boolean;
    identity: boolean | null;
    antifraud: boolean | null;
    invalid?: boolean;
  }[],
) {
  const all = rows.filter((r) => !r.invalid);
  const good = all.filter((r) => r.quality);
  const id = good.filter((r) => r.identity !== null);
  const pad = good.filter((r) => r.antifraud !== null);
  function rate<T>(data: T[], wrong: (r: T) => boolean) {
    const n = data.length,
      errors = data.filter(wrong).length;
    return n
      ? errors + "/" + n + " (" + ((100 * errors) / n).toFixed(1) + "%)"
      : "Sem amostra";
  }
  return {
    Aquisição: rate(all, (r) => !r.quality),
    FAR: rate(
      id.filter((r) => r.kind === "other"),
      (r) => !!r.identity,
    ),
    FRR: rate(
      id.filter((r) => r.kind === "real"),
      (r) => !r.identity,
    ),
    BPCER: rate(
      pad.filter((r) => ["real", "other"].includes(r.kind)),
      (r) => !r.antifraud,
    ),
    ...Object.fromEntries(
      ["print", "screen", "video"].map((k) => [
        "APCER " + k,
        rate(
          pad.filter((r) => r.kind === k),
          (r) => !!r.antifraud,
        ),
      ]),
    ),
  };
}
