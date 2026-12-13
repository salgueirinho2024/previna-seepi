export function metrics(
  rows: {
    kind: string;
    quality: boolean;
    identity: boolean | null;
    antifraud: boolean | null;
    technical?: boolean;
    invalid?: boolean;
  }[],
) {
  const valid = rows.filter((r) => !r.invalid);
  const all = valid.filter((r) => !r.technical);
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
    Técnicas: rate(valid, (r) => !!r.technical),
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

export function sensitivity(
  rows: (Parameters<typeof metrics>[0][number] & {
    mode?: string;
    distance: number | null;
    v1: number | null;
    v2: number | null;
  })[],
) {
  return ["V2", "V2 + V1SE"].flatMap((mode) => {
    const dual = mode !== "V2";
    const usable = rows.filter(
      (r) =>
        r.mode === mode &&
        !r.invalid &&
        !r.technical &&
        r.quality &&
        Number.isFinite(r.distance) &&
        Number.isFinite(r.v2) &&
        (!dual || Number.isFinite(r.v1)),
    );
    if (!usable.length) return [];
    return [
      [0.46, 0.9],
      [0.49, 0.9],
      [0.52, 0.9],
      [0.49, 0.85],
      [0.49, 0.95],
    ].map(([distance, pad]) => {
      const result = metrics(
        usable.map((r) => ({
          ...r,
          identity: r.distance! < distance,
          antifraud: r.v2! >= pad && (!dual || r.v1! >= pad),
        })),
      );
      return {
        mode,
        distance,
        pad,
        n: usable.length,
        FAR: result.FAR,
        FRR: result.FRR,
        BPCER: result.BPCER,
        ...Object.fromEntries(
          Object.entries(result).filter(([key]) => key.startsWith("APCER")),
        ),
      };
    });
  });
}
