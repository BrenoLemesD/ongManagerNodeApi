import app, { swaggerEnabled } from "./app.js";
import { env } from "./config/env.js";

const PORT = Number(env.PORT) || 3333;

app.listen(PORT, () => {
  console.log(`==================================================`);
  console.log(`🚀 SocialElo Express API rodando na porta ${PORT}`);
  if (swaggerEnabled) {
    console.log(`📚 Documentação Swagger disponível em: http://localhost:${PORT}/api-docs`);
  }
  console.log(`==================================================`);
});
