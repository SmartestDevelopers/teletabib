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
      "SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'phone'"
    );
    console.log(JSON.stringify(res.rows, null, 2));
    process.exit(res.rows.length === 1 ? 0 : 2);
  } catch (err) {
    console.error(err);
    process.exit(1);
  } finally {
    await pool.end();
  }
})();
