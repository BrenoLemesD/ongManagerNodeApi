import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import routes from "./routes/index.js";
import { env } from "./config/env.js";
import { errorMiddleware, AppError } from "./middlewares/error.middleware.js";
import { globalLimiter } from "./middlewares/rateLimit.middleware.js";
import { swaggerSpec } from "./config/swagger.js";

const app = express();

// Em produção a API fica atrás do proxy do Dokploy: o IP real vem no X-Forwarded-For.
// Sem isto, o rate limit enxergava todos os usuários como um único IP (o do proxy).
if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

// Configuração de CORS com credenciais (cookies HTTP-Only)
app.use(
  cors({
    origin: (origin, callback) => {
      const allowedOrigins = [
        env.CORS_ORIGIN,
        env.FRONTEND_URL,
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
      ]
        .filter(Boolean)
        .map((allowed) => allowed!.replace(/\/$/, ""));
      // Permite requisições sem origin (ex: Postman, cURL) ou origens permitidas
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new AppError("Origem não permitida pelo CORS.", 403));
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(cookieParser());
app.use(express.json());

// Aplica Rate Limiting Global a todas as rotas da API
app.use(globalLimiter);

// Documentação Swagger em /api-docs: só fora de produção, ou com SWAGGER_ENABLED=true.
// Fica antes do helmet porque a página do Swagger usa scripts que a CSP bloquearia.
export const swaggerEnabled = process.env.NODE_ENV !== "production" || process.env.SWAGGER_ENABLED === "true";
if (swaggerEnabled) {
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
}

// Cabeçalhos de segurança (HSTS, nosniff, proteção contra iframe) e sem X-Powered-By
app.use(helmet());

// Rotas da API
app.use(routes);

// Middleware global de tratamento de erros
app.use(errorMiddleware);

export default app;
