export function local(company: string) {
  return (
    !!company &&
    (process.env.EPI_LOCAL_EMPRESA_ID ?? "")
      .split(",")
      .map((x) => x.trim())
      .includes(company)
  );
}
