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

app.get("/", (req, res) => {
  res.send("Mentor Lagbe Server is running");
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
