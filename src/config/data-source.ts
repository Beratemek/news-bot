import "reflect-metadata";
import * as dotenv from "dotenv";
import { DataSource } from "typeorm";
import { Source } from "../entities/Source";
import { News } from "../entities/News";
import { CompanySetting } from "../entities/CompanySetting";

dotenv.config();

export const AppDataSource = new DataSource({
  type: "postgres",
  host: process.env.DB_HOST ?? "localhost",
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USERNAME ?? "postgres",
  password: process.env.DB_PASSWORD ?? "postgres",
  database: process.env.DB_NAME ?? "news_bot",
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,

  // Geliştirmede true; production'da migration kullanın.
  synchronize: process.env.DB_SYNCHRONIZE === "true",
  logging: process.env.DB_LOGGING === "true",

  entities: [Source, News, CompanySetting],
  migrations: ["src/migrations/*.ts"],
  subscribers: [],
});
