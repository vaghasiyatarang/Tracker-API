// One-time migration for databases created BEFORE companies existed.
// Creates one default company and links all existing users and attendance to it.
//
// Run:  mongosh "<MONGODB_URI>" migrations/001-add-company-to-existing-data.js
// Safe to run twice: it only touches records that have no companyId yet.

const companyEmail = 'default-company@example.com'; // change before running
const companyName = 'Default Company'; // change before running
const timezone = 'Asia/Kolkata'; // the timezone the old code used

let company = db.companies.findOne({ email: companyEmail });

if (!company) {
  const now = new Date();
  const result = db.companies.insertOne({
    name: companyName,
    email: companyEmail,
    timezone,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });
  company = { _id: result.insertedId };
}

const users = db.users.updateMany(
  { companyId: { $exists: false } },
  { $set: { companyId: company._id } },
);

const attendance = db.attendances.updateMany(
  { companyId: { $exists: false } },
  { $set: { companyId: company._id } },
);

print(`Company: ${company._id}`);
print(`Users updated: ${users.modifiedCount}`);
print(`Attendance records updated: ${attendance.modifiedCount}`);
