import express from "express";
import cors from "cors";
import { MongoClient } from "mongodb";
import dotenv from "dotenv";
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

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
const tutions = database.collection("tutions");

app.get("/", (req, res) => {
  res.send("Mentor Lagbe Server is running");
});
//Users Related API
app.get("/users", async (req, res) => {
  const result = await users.find({}).toArray();
  res.send(result);
});

//Tution Post API
app.post("/tutions", async (req, res) => {
  const tution = req.body;
  const result = await tutions.insertOne(tution);
  res.send(result);
});

//Tution Data Find By User Id
app.get("/tutions", async (req, res) => {
  const query = {};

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
      try {
        const { ObjectId } = require("mongodb");
        query.postId = new ObjectId(req.query.postId);
      } catch {
        query.postId = req.query.postId;
      }
    }
    if (req.query.search) {
      query.$or = [
        { subject: { $regex: req.query.search, $options: "i" } },
        { mode: { $regex: req.query.search, $options: "i" } },
      ];
    }
  }
  const cursor = tutions.find(query);
  const result = await cursor.toArray();
  res.send(result);
});
//Tution Delete API


app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
