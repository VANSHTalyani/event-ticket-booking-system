require('dotenv').config();
const app = require('./app');
const { getDb } = require('./db');

const PORT = process.env.PORT || 5000;

getDb();

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
