const RULES: [RegExp, string][] = [
  [/\b(postgres(?:ql)?:\/\/)[^@\s]+@/gi, "$1[secret]@"],
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]"],
  [/\b(Bearer|Basic)\s+[\w.~+/=-]+/gi, "$1 [secret]"],
  [/\b(sk|pk|sb|sbp|whsec)[-_][\w-]{8,}/g, "[key]"],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, "[token]"],
  [/([?&](?:sig|token|token_hash|code|key|secret|password)=)[^&\s"']+/gi, "$1[secret]"],
  [/\b(forme_\w+|sb-[\w.-]+)=[^;\s"',]+/g, "$1=[secret]"],
  // Postgres quotes the offending values: `Key (email)=(x) already exists`, `Failing row contains (...)`.
  [/=\([^)]*\)/g, "=([value])"],
  [/(Failing row contains )\(.*\)/gs, "$1([row])"],
  [/\b[a-f0-9]{32,}\b/gi, "[hash]"],
  [/(?:[A-Za-z]:)?[\\/]+(?:Users|home)[\\/]+[^\\/]+/g, "~"],
];

/** Masks emails, tokens, keys, row values and home folders before text reaches a log. */
export function redact(text: string): string {
  return RULES.reduce((out, [pattern, to]) => out.replace(pattern, to), text);
}
