export function local(company: string) {
  return !!company && company === process.env.EPI_LOCAL_EMPRESA_ID;
}
