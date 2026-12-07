import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import pg from 'pg';

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

// Postgres devuelve smallint como número, pero por si acaso convertimos
const fila = (r) => ({
  id: Number(r.id),
  email: r.email,
  vacation_days: Number(r.vacation_days),
  sick_days: Number(r.sick_days),
});

const app = express();
app.use(cors());
app.use(express.json());

app.get('/', (_req, res) => res.json({ ok: true, api: 'dias-libres' }));

// GET /api/dias-libres            -> todos los empleados
// GET /api/dias-libres?email=x    -> solo ese correo
app.get('/api/dias-libres', async (req, res) => {
  try {
    const email = (req.query.email || '').trim().toLowerCase();
    const { rows } = email
      ? await pool.query('SELECT * FROM dias_libres WHERE LOWER(TRIM(email)) = $1 ORDER BY id', [email])
      : await pool.query('SELECT * FROM dias_libres ORDER BY id');
    res.json(rows.map(fila));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/dias-libres/:id', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM dias_libres WHERE id = $1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'No encontrado' });
    res.json(fila(rows[0]));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/dias-libres', async (req, res) => {
  try {
    const { email, vacation_days = 0, sick_days = 0 } = req.body;
    if (!email) return res.status(400).json({ error: 'El email es obligatorio' });
    const { rows } = await pool.query(
      'INSERT INTO dias_libres (email, vacation_days, sick_days) VALUES ($1, $2, $3) RETURNING *',
      [email.trim().toLowerCase(), Number(vacation_days), Number(sick_days)]
    );
    res.status(201).json(fila(rows[0]));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// PUT parcial: solo actualiza los campos que mandes
app.put('/api/dias-libres/:id', async (req, res) => {
  try {
    const { email, vacation_days, sick_days } = req.body;
    const { rows } = await pool.query(
      `UPDATE dias_libres SET
         email = COALESCE($1, email),
         vacation_days = COALESCE($2, vacation_days),
         sick_days = COALESCE($3, sick_days)
       WHERE id = $4 RETURNING *`,
      [
        email ? email.trim().toLowerCase() : null,
        vacation_days ?? null,
        sick_days ?? null,
        req.params.id,
      ]
    );
    if (!rows.length) return res.status(404).json({ error: 'No encontrado' });
    res.json(fila(rows[0]));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/dias-libres/:id', async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM dias_libres WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'No encontrado' });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`API escuchando en http://localhost:${PORT}`));
