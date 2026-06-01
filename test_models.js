/* eslint-disable @typescript-eslint/no-require-imports */

const { GoogleGenerativeAI } = require("@google/generative-ai");

async function listModels() {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    console.error("Missing GEMINI_API_KEY");
    return;
  }

  const genAI = new GoogleGenerativeAI(apiKey);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
    );
    const data = await response.json();
    console.log("Available models:");
    data.models.forEach((m) => console.log(m.name));

    await genAI.getGenerativeModel({ model: "gemini-flash-lite-latest" });
  } catch (err) {
    console.error(err);
  }
}

listModels();
