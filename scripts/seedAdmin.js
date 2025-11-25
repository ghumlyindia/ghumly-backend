// seedAdmin.js - Idempotent admin seeder
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

async function run() {
  const mongoUri = process.env.MONGODB_URI;
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME || 'Ghumly Admin';
  const phone = process.env.ADMIN_PHONE || '9999999999';

  if (!mongoUri) {
    console.error('MONGODB_URI is not set');
    process.exit(1);
  }
  if (!email || !password) {
    console.error('ADMIN_EMAIL and ADMIN_PASSWORD must be set');
    process.exit(1);
  }

  await mongoose.connect(mongoUri, { useNewUrlParser: true, useUnifiedTopology: true });

  try {
    const existing = await User.findOne({ email });
    if (existing) {
      let needsSave = false;
      if (existing.role !== 'admin') {
        existing.role = 'admin';
        needsSave = true;
      }
      if (!existing.isVerified) {
        existing.isVerified = true;
        needsSave = true;
      }
      if (password) {
        // Force password reset via setter; pre-save hook will hash it
        existing.password = password;
        needsSave = true;
      }
      if (name && existing.name !== name) {
        existing.name = name;
        needsSave = true;
      }
      if (!existing.phone) { existing.phone = phone; needsSave = true; }
      if (needsSave) {
        await existing.save();
        console.log(`Updated existing admin: ${email}`);
      } else {
        console.log(`Admin already up-to-date: ${email}`);
      }
    } else {
      await User.create({ name, email, password, role: 'admin', isVerified: true, phone });
      console.log(`Created admin: ${email}`);
    }
    process.exit(0);
  } catch (err) {
    console.error('Seeder error:', err);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

run();


