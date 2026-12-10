/**
 * Escape de HTML para os e-mails.
 *
 * Nome de convidado, título de tarefa, nome da organização etc. vêm de quem usa o sistema
 * (inclusive da inscrição pública em eventos, sem login). Sem escape, alguém poderia
 * injetar links e HTML num e-mail enviado pelo nosso domínio.
 */
const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ENTITIES[c]);
}

/** Escapa todos os campos de texto das props de um template. */
export function escapeProps<T extends object>(props: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    out[key] = typeof value === "string" ? escapeHtml(value) : value;
  }
  return out as T;
}
