export const studyKeys = {
  all: ["drone-studies"] as const,
  list: ["drone-studies", "list"] as const,
  detail: (id: string) => ["drone-studies", "detail", id] as const,
};
