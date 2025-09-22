require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  password: process.env.DB_PASSWORD || 'Medical@Booking123!',
  port: parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'medical_booking'
});

(async () => {
  try {
    const res = await pool.query(
      "SELECT column_name FROM information_schema.columns WHERE table_name = 'appointments' ORDER BY ordinal_position"
    );
    console.log(res.rows.map(r => r.column_name).join(','));
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  } finally {
    await pool.end();
  }
})();
