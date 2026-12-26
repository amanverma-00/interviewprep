import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function clearDB() {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
        console.error('❌ MONGODB_URI not set in .env');
        process.exit(1);
    }

    console.log('Connecting to MongoDB...');
    await mongoose.connect(uri);
    console.log('✅ Connected\n');

    console.log('Dropping database...');
    await mongoose.connection.db?.dropDatabase();
    console.log('✅ Database dropped successfully');

    await mongoose.disconnect();
    console.log('\nDisconnected from MongoDB.');
}

clearDB().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
