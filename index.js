import express from "express";
import cors from "cors";
import { MongoClient, ObjectId } from "mongodb";
import dotenv from "dotenv";
import Stripe from "stripe";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

app.use(express.json());
app.use(cors());

const client = new MongoClient(
  `mongodb://${process.env.DB_USER}:${process.env.DB_PASS}@ac-6bz1cgi-shard-00-00.sirnlfh.mongodb.net:27017,ac-6bz1cgi-shard-00-01.sirnlfh.mongodb.net:27017,ac-6bz1cgi-shard-00-02.sirnlfh.mongodb.net:27017/?ssl=true&replicaSet=atlas-jcpjqo-shard-0&authSource=admin`,
);

export async function connectToMongoDB() {
  try {
    await client.connect();
    console.log("You successfully connected to MongoDB!");
    return client;
  } catch (err) {
    console.dir(err);
  }
}

const connectedClient = await connectToMongoDB();
const database = connectedClient.db("mentorlagbe");
const users = database.collection("user");
const sessions = database.collection("session");
const tutions = database.collection("tutions");
const applications = database.collection("applications");
const payments = database.collection("payments");

const buildIdFilter = (id) => {
  const conditions = [{ postId: id }];
  if (/^[a-f\d]{24}$/i.test(id)) {
    conditions.push({ _id: new ObjectId(id) });
  }
  return { $or: conditions };
};

app.get("/", (req, res) => {
  res.send("Mentor Lagbe Server is running");
});

const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    res.status(401).send({ message: "Unauthorized" });
    return;
  }
  const token = authHeader.split(" ")[1];
  if (!token) {
    res.status(401).send({ message: "Unauthorized" });
    return;
  }
  const query = { token };
  const result = await sessions.findOne(query);
  if (!result) {
    res.status(401).send({ message: "Unauthorized" });
    return;
  }
  const userId = result.userId;
  const userQuery = { _id: new ObjectId(userId) };
  const user = await users.findOne(userQuery);
  if (!user) {
    res.status(401).send({ message: "Unauthorized" });
    return;
  }
  req.user = user;
  next();
};

const verifyStudent = async (req, res, next) => {
  if (req.user.role != "Student") {
    res.status(403).send({ message: "Forbidden" });
    return;
  }
  next();
};
const verifyTeacher = async (req, res, next) => {
  if (req.user.role != "Teacher") {
    res.status(403).send({ message: "Forbidden" });
    return;
  }
  next();
};
const verifyAdmin = async (req, res, next) => {
  if (req.user.role != "Admin") {
    res.status(403).send({ message: "Forbidden" });
    return;
  }
  next();
};
//Users Related API
app.get("/users", verifyToken, verifyAdmin, async (req, res) => {
  const cursor = users.find({});
  const result = await cursor.toArray();
  res.send(result);
});

//User Role Update API For Admin
app.patch("/users/:id/role", verifyToken, verifyAdmin, async (req, res) => {
  const id = req.params.id;
  const query = { _id: new ObjectId(id) };
  const updatedDoc = {
    $set: {
      role: req.body.role,
    },
  };
  const result = await users.updateOne(query, updatedDoc);
  res.send(result);
});

//User Profile Update API
app.patch("/users/:id/profile", verifyToken, async (req, res) => {
  try {
    const id = req.params.id;
    const { name, phone, image } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).send({
        success: false,
        message: "Name is required.",
      });
    }

    const query = ObjectId.isValid(id) ? { _id: new ObjectId(id) } : { id: id };

    const updateData = {
      name: name.trim(),
      phone: phone?.trim() || "",
      image: image || "",
    };

    await users.updateOne(query, {
      $set: updateData,
    });

    if (typeof phone === "string") {
      updateData.phone = phone.trim();
    }

    if (typeof image === "string" && image.trim()) {
      updateData.image = image.trim();
    }

    const result = await users.updateOne(query, { $set: updateData });

    if (result.matchedCount === 0) {
      return res.status(404).send({
        success: false,
        message: "User not found.",
      });
    }
    res.send({
      success: true,
      message: "Profile updated successfully.",
    });
  } catch (error) {
    res.status(500).send({
      success: false,
      message: "Failed to update profile.",
    });
  }
});

//Tution Post API
app.post("/tutions", verifyToken, verifyTeacher, async (req, res) => {
  const tution = req.body;
  const result = await tutions.insertOne(tution);
  res.send(result);
});

app.get("/featured-tutions", async (req, res) => {
  const result = await tutions
    .find({ approvalStatus: "approved", isActive: true })
    .limit(6)
    .toArray();
  res.send(result);
});
//Browse Tutions API
app.get("/tutions/browse", async (req, res) => {
  try {
    const query = {
      approvalStatus: "approved",
      isActive: true,
    };

    const result = await tutions.find(query).toArray();

    res.status(200).send(result);
  } catch (error) {
    res.status(500).send({
      message: "Failed to fetch browse tutions",
      error: error.message,
    });
  }
});

//Tution Post Update API
app.patch("/tutions/:id", verifyToken, verifyTeacher, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, subject, mode, fee, level, location, daysPerWeek } =
      req.body;

    const updateData = {};
    if (title !== undefined) updateData.title = title;
    if (subject !== undefined) updateData.subject = subject;
    if (mode !== undefined) updateData.mode = mode;
    if (fee !== undefined) updateData.fee = fee;
    if (level !== undefined) updateData.classLevel = level;
    if (location !== undefined) updateData.location = location;
    if (daysPerWeek !== undefined) updateData.daysPerWeek = daysPerWeek;

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    const filter = buildIdFilter(id);

    const result = await tutions.updateOne(filter, { $set: updateData });

    if (result.matchedCount === 0) {
      return res.status(404).json({ error: "Tution not found" });
    }

    const updated = await tutions.findOne(filter);
    res.json(updated);
  } catch (error) {
    console.error("Update tution error:", error);
    res.status(500).json({ error: "Failed to update tution" });
  }
});

//Tution Data Find By User Id
app.get("/tutions/teacher", verifyToken, verifyTeacher, async (req, res) => {
  const query = {};
  console.log(req.headers);
  if (req.query) {
    if (req.query.mode) {
      query.mode = req.query.mode;
    }
    if (req.query.classLevel) {
      query.classLevel = req.query.classLevel;
    }
    if (req.query.subject) {
      query.subject = req.query.subject;
    }
    if (req.query.postId && req.query.postId !== "undefined") {
      query.postId = req.query.postId;
    }

    if (req.query.teacherId) {
      query.postId = req.query.teacherId;
    }
    if (req.query.search) {
      query.$or = [
        { subject: { $regex: req.query.search, $options: "i" } },
        { title: { $regex: req.query.search, $options: "i" } },
        { mode: { $regex: req.query.search, $options: "i" } },
        { classLevel: { $regex: req.query.search, $options: "i" } },
      ];
    }
  }
  const cursor = tutions.find(query);
  const result = await cursor.toArray();
  res.send(result);
});
//Tution Status Toggle API
app.patch("/tutions/:id/status", async (req, res) => {
  const { id } = req.params;
  const { approvalStatus } = req.body;

  if (typeof approvalStatus !== "string") {
    return res
      .status(400)
      .send({ success: false, error: "approval status needs to be string" });
  }
  try {
    const result = await tutions.updateOne(buildIdFilter(id), {
      $set: { approvalStatus },
    });

    if (result.matchedCount === 0) {
      return res
        .status(404)
        .send({ success: false, error: "Tution not found" });
    }

    res.send({ success: true, data: { id, isActive } });
  } catch (err) {
    console.error("Toggle tution status error:", err);
    res
      .status(500)
      .send({ success: false, error: "Failed to toggle tution status" });
  }
});
//Tution Delete API
app.delete("/tutions/:id", verifyToken, verifyTeacher, async (req, res) => {
  const id = req.params.id;
  const query = { _id: new ObjectId(id) };
  const result = await tutions.deleteOne(query);
  res.send(result);
});

//Tution Details API
app.get("/tutions/:id", async (req, res) => {
  const { id } = req.params;
  if (!ObjectId.isValid(id)) {
    return res.status(400).send({ message: "Invalid id" });
  }

  const result = await tutions.findOne({ _id: new ObjectId(id) });
  if (!result) {
    return res.status(404).send({ message: "Tuition not found" });
  }

  res.send(result);
});

app.get("/tutions/by-post-id/:postId", async (req, res) => {
  try {
    const { postId } = req.params;
    const tuition = await tutions.findOne({ postId });
    if (!tuition) return res.status(404).send({ message: "Not found" });
    res.send(tuition);
  } catch (err) {
    res.status(500).send({ message: "Server error" });
  }
});
//Admin tution post get api
app.get("/tutions", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const result = await tutions.find({}).sort({ _id: -1 }).toArray();

    res.status(200).send(result);
  } catch (error) {
    console.error("Failed to fetch tutions:", error);
    res.status(500).send({
      success: false,
      message: "Failed to fetch tution posts",
    });
  }
});
//Tution Status Update API Admin
app.patch(
  "/tutions/:id/status/admin",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    try {
      const id = req.params.id;
      const { approvalStatus } = req.body;

      const allowedStatuses = ["pending", "approved", "rejected"];

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({
          success: false,
          message: "Invalid tution ID",
        });
      }

      if (!allowedStatuses.includes(approvalStatus)) {
        return res.status(400).send({
          success: false,
          message: "Invalid approval status",
        });
      }

      const result = await tutions.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            approvalStatus: approvalStatus,
          },
        },
      );

      if (result.matchedCount === 0) {
        return res.status(404).send({
          success: false,
          message: "Tution post not found",
        });
      }

      res.status(200).send({
        success: true,
        message: "Tution status updated successfully",
      });
    } catch (error) {
      console.error("Tution Status Update Error:", error);

      res.status(500).send({
        success: false,
        message: "Internal server error",
      });
    }
  },
);
//tution Status update for teacher api
app.patch(
  "/tutions/:id/status/teacher",
  verifyToken,
  verifyTeacher,
  async (req, res) => {
    try {
      const id = req.params.id;
      const { isActive } = req.body;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({
          success: false,
          error: "Invalid tuition ID",
        });
      }

      if (typeof isActive !== "boolean") {
        return res.status(400).send({
          success: false,
          error: "isActive must be a boolean",
        });
      }

      const result = await tutions.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            isActive: isActive,
          },
        },
      );

      if (result.matchedCount === 0) {
        return res.status(404).send({
          success: false,
          error: "Tuition not found",
        });
      }

      res.status(200).send({
        success: true,
        message: `Tuition ${isActive ? "activated" : "closed"} successfully`,
        isActive: isActive,
      });
    } catch (error) {
      console.error("Failed to update tuition status:", error);

      res.status(500).send({
        success: false,
        error: "Internal server error",
      });
    }
  },
);

//Application Related API
app.post("/applications", verifyToken, verifyStudent, async (req, res) => {
  try {
    const { userId, tutionId } = req.body;

    if (!userId || !tutionId) {
      return res.status(400).send({ message: "Invalid data" });
    }

    const result = await applications.insertOne({
      ...req.body,
      status: "pending",
    });
    res.status(201).send({ insertedId: result.insertedId });
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Server error" });
  }
});

//Applications Count
app.get("/applications/count", async (req, res) => {
  const query = {};
  if (req.query.applicantId) {
    query.userId = req.query.applicantId;
  }
  const result = await applications.countDocuments(query);
  res.send({ count: result });
});

app.get("/applications", verifyToken, verifyTeacher, async (req, res) => {
  try {
    const teacherId = req.query.teacherId;
    if (!teacherId) {
      return res.status(401).send({ message: "Unauthorized" });
    }

    const query = { tutionId: teacherId };
    if (req.query.applicantId) query.userId = req.query.applicantId;

    const result = await applications.find(query).toArray();
    res.send(result);
  } catch (err) {
    res.status(500).send({ message: "Failed to load applications" });
  }
});

//Application Status Update
app.patch("/applications/:id", verifyToken, verifyTeacher, async (req, res) => {
  try {
    const { status, userId } = req.body;

    if (
      !ObjectId.isValid(req.params.id) ||
      !ObjectId.isValid(userId) ||
      !["approved", "rejected"].includes(status)
    ) {
      return res.status(400).send({ message: "Invalid request" });
    }

    const user = await database
      .collection("user")
      .findOne({ _id: new ObjectId(userId) });
    if (user?.role !== "Teacher") {
      return res.status(403).send({ message: "Teachers only" });
    }

    const _id = new ObjectId(req.params.id);
    const application = await applications.findOne({ _id });
    if (!application) {
      return res.status(404).send({ message: "Application not found" });
    }

    if (application.tutionId !== userId) {
      return res.status(403).send({ message: "Not your tuition post" });
    }

    const result = await applications.updateOne({ _id }, { $set: { status } });
    res.send(result);
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: "Update failed" });
  }
});
//Payments Related API
app.post("/payments/checkout-verify", async (req, res) => {
  try {
    const { sessionId } = req.body;

    if (!sessionId) {
      return res.status(400).send({
        success: false,
        message: "Session ID is required",
      });
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);

    const {
      id,
      status,
      payment_status,
      customer_email,
      metadata,
      payment_intent,
      amount_total,
      currency,
    } = session;

    if (status !== "complete" || payment_status !== "paid") {
      return res.status(400).send({
        success: false,
        message: "Payment verification failed",
      });
    }

    const payment = {
      userId: metadata.userId,
      userEmail: metadata.userEmail || customer_email,
      userName: metadata.userName,
      planName: metadata.planName,
      role: metadata.userRole,
      amount: amount_total,
      currency: currency,
      transactionId: payment_intent,
      stripeSessionId: id,
      paymentStatus: payment_status,
      paymentDate: new Date(),
    };

    const existingPayment = await payments.findOne({
      stripeSessionId: id,
    });

    if (existingPayment) {
      return res.send({
        success: true,
        message: "Payment already verified",
        payment: existingPayment,
      });
    }

    const result = await payments.insertOne(payment);

    const updateResult = await users.updateOne(
      { _id: new ObjectId(metadata.userId) },
      {
        $set: {
          plan: "pro",
        },
      },
    );

    res.send({
      success: true,
      result,
      updateResult,
    });
  } catch (error) {
    res.status(500).send({
      success: false,
      message: error.message,
    });
  }
});

//Payments API for Admin
app.get("/payments", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const result = await payments.find({}).sort({ paymentDate: -1 }).toArray();

    res.status(200).send(result);
  } catch (error) {
    console.error("Failed to fetch payments:", error);

    res.status(500).send({
      success: false,
      message: "Failed to fetch transactions",
    });
  }
});

//Teacher DashBoard OverView API
app.get(
  "/teachers/:teacherId/stats",
  verifyToken,
  verifyTeacher,
  async (req, res) => {
    try {
      const { teacherId } = req.params;

      const posts = await tutions
        .find({ postId: teacherId }, { projection: { postId: 1 } })
        .toArray();
      const postIds = posts.map((p) => p.postId).filter(Boolean);

      const totalApplicants = postIds.length
        ? await applications.countDocuments({ tutionId: { $in: postIds } })
        : 0;

      res.send({ totalTutions: posts.length, totalApplicants });
    } catch (err) {
      res.status(500).send({ message: "Server Error" });
    }
  },
);
//Admin Dashboard Overview
app.get("/admin/overview", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const [
      totalUsers,
      totalTutors,
      totalStudents,
      totalApprovedPosts,
      totalPendingPosts,
      revenueResult,
    ] = await Promise.all([
      users.countDocuments({}),
      users.countDocuments({ role: "Teacher" }),
      users.countDocuments({ role: "Student" }),
      tutions.countDocuments({ approvalStatus: "approved" }),
      tutions.countDocuments({ approvalStatus: "pending" }),
      payments
        .aggregate([
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: "$amount" },
            },
          },
        ])
        .toArray(),
    ]);

    res.status(200).send({
      success: true,
      totalUsers,
      totalTutors,
      totalStudents,
      totalApprovedPosts,
      totalPendingPosts,
      totalStripeRevenue: revenueResult[0]?.totalRevenue || 0,
    });
  } catch (error) {
    console.error("Admin Overview Error:", error);

    res.status(500).send({
      success: false,
      message: "Failed to fetch admin overview",
    });
  }
});
//Student DashBoard Applications Find API
app.get(
  "/students/:userId/applications",
  verifyToken,
  verifyStudent,
  async (req, res) => {
    try {
      const { userId } = req.params;
      if (!userId) return res.status(400).send({ message: "Invalid data" });

      const result = await applications
        .find({ userId })
        .sort({ _id: -1 })
        .toArray();
      res.send(result);
    } catch (err) {
      res.status(500).send({ message: "Server Error" });
    }
  },
);

app.delete(
  "/applications/:id",
  verifyToken,
  verifyStudent,
  async (req, res) => {
    try {
      const { id } = req.params;
      const { userId } = req.query;

      if (!ObjectId.isValid(id) || !userId) {
        return res.status(400).send({ message: "Invalid data" });
      }

      const result = await applications.deleteOne({
        _id: new ObjectId(id),
        userId,
        status: { $in: ["pending", null] },
      });

      if (result.deletedCount === 0) {
        return res
          .status(404)
          .send({ message: "Application not found or no longer pending" });
      }
      res.send({ deleted: true });
    } catch (err) {
      res.status(500).send({ message: "Server error" });
    }
  },
);

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

export default app;
