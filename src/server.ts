import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createApiRouter } from './api/routes.js';
import { createInMemoryStore } from './data/store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '../public');

const PORT = Number(process.env.PORT ?? 3000);

const app = express();
const store = createInMemoryStore(new Date());

app.use(express.json());
app.use('/api', createApiRouter(store));

app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      fpType: 'Left',
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Nieprawidłowy format JSON w treści żądania.',
      },
    });
    return;
  }
  next(err);
});

app.use(express.static(PUBLIC_DIR));

app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`System Rezerwacji Sal Konferencyjnych (FP) działa pod adresem: http://localhost:${PORT}`);
});
