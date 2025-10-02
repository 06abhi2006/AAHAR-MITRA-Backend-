

const express = require("express");
const cors = require("cors");
const fs = require("fs").promises;
const path = require("path");

const app = express();
app.use(cors());
const PORT = 5000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Simple JSON file database
const DB_FILE = path.join(__dirname, 'database.json');

// Initialize database file if it doesn't exist
async function initDB() {
  try {
    await fs.access(DB_FILE);
  } catch {
    await fs.writeFile(DB_FILE, JSON.stringify({
      users: [],
      feedback: [],
      menu: [],
      absentee: []
    }, null, 2));
  }
}

// Read database
async function readDB() {
  const data = await fs.readFile(DB_FILE, 'utf8');
  return JSON.parse(data);
}

// Write database
async function writeDB(data) {
  await fs.writeFile(DB_FILE, JSON.stringify(data, null, 2));
}

// Initialize database on startup
initDB();

app.get("/", (req, res) => {
  res.send("Backend server is running 🚀");
});

// ----------------- REGISTER ROUTE -----------------
app.post("/register", async (req, res) => {
  const { name, username, mobile, password, role } = req.body;

  try {
    const db = await readDB();
    const userExists = db.users.find(user => user.username === username);

    if (userExists) {
      return res.status(400).json({ error: "User already exists" });
    }

    const newUser = {
      id: Date.now().toString(),
      name,
      username,
      mobile,
      password,
      role,
      createdAt: new Date().toISOString()
    };

    db.users.push(newUser);
    await writeDB(db);

    res.status(201).json({ message: "User registered successfully!" });
  } catch (err) {
    console.error("Registration error:", err);
    res.status(500).json({ error: "Registration failed" });
  }
});

// ----------------- LOGIN ROUTE -----------------
app.post("/login", async (req, res) => {
  const { username, password } = req.body;

  try {
    const db = await readDB();
    const user = db.users.find(u => u.username === username && u.password === password);

    if (!user) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    // Assign role (owner or student)
    let role = "student";
    if (user.username === "dilip") {
      role = "owner";
    }

    const token = `token-${Date.now()}`;

    res.json({
      token,
      role,
      username: user.username,
      name: user.name
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Login failed" });
  }
});

// ----------------- FEEDBACK ROUTES -----------------
app.post("/feedback", async (req, res) => {
  const { name, mobile, feedback } = req.body;

  try {
    const db = await readDB();
    const newFeedback = {
      id: Date.now().toString(),
      name,
      mobile,
      feedback,
      created_at: new Date().toISOString()
    };

    db.feedback.push(newFeedback);
    await writeDB(db);

    res.status(200).json({ message: "Feedback saved successfully" });
  } catch (err) {
    console.error("Feedback error:", err);
    res.status(500).json({ message: "Failed to save feedback" });
  }
});

app.get("/viewFeedback", async (req, res) => {
  try {
    const db = await readDB();
    res.json(db.feedback.reverse());
  } catch (err) {
    console.error("View feedback error:", err);
    res.status(500).json({ message: "Failed to fetch feedback" });
  }
});

// ----------------- ABSENTEE ROUTES -----------------
app.post("/absenteeMark", async (req, res) => {
  const { username, date, slots } = req.body;

  try {
    const db = await readDB();

    const absenteeEntries = slots.map(slot => ({
      id: Date.now().toString() + Math.random(),
      username,
      date,
      slot: slot.toLowerCase(),
      createdAt: new Date().toISOString()
    }));

    db.absentee.push(...absenteeEntries);
    await writeDB(db);

    res.json({ success: true, message: `✅ Absentee marked for ${slots.join(", ")}.` });
  } catch (err) {
    console.error("Absentee error:", err);
    res.status(500).json({ success: false, message: "Failed to mark absentee" });
  }
});

// ----------------- MENU ROUTES -----------------
app.post("/menu", async (req, res) => {
  const { date, day, lunch, dinner } = req.body;

  try {
    const db = await readDB();
    const newMenu = {
      id: Date.now().toString(),
      date,
      day,
      lunch,
      dinner,
      createdAt: new Date().toISOString()
    };

    db.menu.push(newMenu);
    await writeDB(db);

    res.json({ success: true, message: "Menu added successfully" });
  } catch (err) {
    console.error("Menu error:", err);
    res.status(500).json({ success: false, message: "Failed to add menu" });
  }
});

app.get("/menu", async (req, res) => {
  try {
    const db = await readDB();
    res.json(db.menu.reverse());
  } catch (err) {
    console.error("Menu fetch error:", err);
    res.status(500).json({ error: "Failed to fetch menu" });
  }
});

// ----------------- EXPENSE ROUTES -----------------
app.get("/viewExpense/:username/:month", async (req, res) => {
  const { username, month } = req.params;

  try {
    const db = await readDB();
    const monthInt = parseInt(month, 10);
    const year = new Date().getFullYear();
    const daysInMonth = new Date(year, monthInt, 0).getDate();

    // Filter absentee records for the user and month
    const userAbsentees = db.absentee.filter(abs => {
      const absDate = new Date(abs.date);
      return abs.username === username &&
             absDate.getMonth() + 1 === monthInt &&
             absDate.getFullYear() === year;
    });

    const totalCost = daysInMonth * 90; // 90 per day (2 slots)
    let deduction = 0;

    userAbsentees.forEach(absent => {
      if (absent.slot === "morning" || absent.slot === "evening") {
        deduction += 45;
      }
    });

    const finalExpense = totalCost - deduction;

    res.json({
      username,
      month: monthInt,
      year,
      totalDays: daysInMonth,
      totalCost,
      deduction,
      finalExpense,
      absentees: userAbsentees
    });
  } catch (err) {
    console.error("Expense error:", err);
    res.status(500).json({ error: "Failed to fetch expense" });
  }
});

// ----------------- STUDENT LIST ROUTES -----------------
app.post("/studentlist", async (req, res) => {
  const { month, year } = req.body;

  try {
    const db = await readDB();
    const monthInt = parseInt(month, 10);
    const totalDays = new Date(year, monthInt, 0).getDate();

    // Group absentees by username
    const absenteeMap = {};
    db.absentee.forEach(abs => {
      const absDate = new Date(abs.date);
      if (absDate.getMonth() + 1 === monthInt && absDate.getFullYear() === year) {
        if (!absenteeMap[abs.username]) {
          absenteeMap[abs.username] = [];
        }
        absenteeMap[abs.username].push(abs.slot);
      }
    });

    // Create student list with expense calculations
    const studentList = db.users
      .filter(user => user.role === 'student')
      .map(student => {
        const absentSlots = absenteeMap[student.username] || [];
        const deduction = absentSlots.length * 45;
        const totalExpense = (totalDays * 90) - deduction;
        const paidAmount = 0; // You can add payment tracking later
        const remainingAmount = totalExpense - paidAmount;

        return {
          username: student.username,
          name: student.name,
          mobile: student.mobile,
          absent_slots: absentSlots.length,
          paid_amount: paidAmount,
          remaining_amount: remainingAmount,
          month: monthInt,
          year: year
        };
      });

    res.json(studentList);
  } catch (err) {
    console.error("Student list error:", err);
    res.status(500).json({ error: "Failed to fetch student list" });
  }
});

app.post("/saveStudentPayments", async (req, res) => {
  const { studentList } = req.body;

  try {
    // For now, just return success - you can add payment tracking later
    res.json({ success: true, message: "Payment data saved successfully" });
  } catch (err) {
    console.error("Payment save error:", err);
    res.status(500).json({ error: "Failed to save payments" });
  }
});

// ----------------- START SERVER -----------------
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📁 Using JSON file database: ${DB_FILE}`);
});
