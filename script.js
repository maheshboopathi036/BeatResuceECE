
import { initializeApp } from
"https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

import {
  getDatabase,
  ref,
  onValue
} from
"https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

/* FIREBASE CONFIGURATION */

const firebaseConfig = {
  apiKey: "AIzaSyCKyGYOpA6X4UfJ3bFBncwzioBCkCpH0HM",
  authDomain: "human-life-detection.firebaseapp.com",
  databaseURL: "https://human-life-detection-default-rtdb.firebaseio.com",
  projectId: "human-life-detection",
  appId: "1:228201308843:web:e4237b141705fdbbdf0dee"
};

/* INITIALIZE FIREBASE */

const app = initializeApp(firebaseConfig);
const database = getDatabase(app);
const sensorRef = ref(database, "rescue/status");

/* HELPERS */

const $ = id => document.getElementById(id);

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value;
}

function setConnection(status) {
  setText("connectionStatus", status);
  setText("firebaseStatus", status);
  setText("databaseStatus", status);
  setText("sideConnection", status);

  const receiver = $("receiverStatus");
  if (receiver) {
    receiver.textContent =
      status === "CONNECTED" ? "ONLINE" :
      status === "ERROR" ? "ERROR" : "WAITING";
  }
}

/* LIVE CLOCK */

function updateClock() {
  const now = new Date();

  setText(
    "liveClock",
    now.toLocaleTimeString("en-IN", {
      hour12: false
    })
  );

  setText(
    "liveDate",
    now.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    })
  );
}

updateClock();
setInterval(updateClock, 1000);

/* TIMESTAMP FORMATTING */

function formatDatabaseTime(value) {
  if (value === null || value === undefined) {
    return "--";
  }

  const number = Number(value);

  // Unix timestamp in milliseconds
  if (Number.isFinite(number) && number > 1e12) {
    return new Date(number).toLocaleString("en-IN");
  }

  // Unix timestamp in seconds
  if (Number.isFinite(number) && number > 1e9) {
    return new Date(number * 1000).toLocaleString("en-IN");
  }

  // Preserve values such as ESP32 uptime counters
  return String(value);
}

/* EXPERIMENTAL SENSOR ANALYSIS
   This is a transparent heuristic demo.
   It is NOT a trained AI model or human detector.
*/

let previous = null;

function analyzeSensor(data) {
  const x = Number(data.x);
  const y = Number(data.y);
  const z = Number(data.z);

  const validAxes = [x, y, z].every(Number.isFinite);

  const rawMovement = data.movement;
  const movement = Number(rawMovement);

  let movementDetected =
    rawMovement === true ||
    String(rawMovement).toLowerCase() === "true" ||
    movement === 1;

  let maxChange = 0;

  if (validAxes && previous) {
    maxChange = Math.max(
      Math.abs(x - previous.x),
      Math.abs(y - previous.y),
      Math.abs(z - previous.z)
    );
  }

  if (validAxes) {
    previous = { x, y, z };
  }

  // Activity index is based on the receiver movement flag.
  // The additional change component is only illustrative.
  let activity = 0;

  if (movementDetected) {
    activity = 70 + Math.min(
      30,
      Math.round(maxChange / 10)
    );
  } else if (validAxes && previous && maxChange > 0) {
    activity = 0;
  }

  activity = Math.max(0, Math.min(100, activity));

  return {
    activity,
    movementDetected,
    maxChange
  };
}

/* AI DISPLAY */

function updateAI(data) {
  const result = analyzeSensor(data);

  const activity = result.activity;

  setText("activityValue", activity + "%");
  setText("ringValue", activity + "%");

  setText(
    "movementValue",
    data.movement ?? "--"
  );

  setText(
    "aiMovement",
    result.movementDetected ? "MOTION" : "NO MOTION"
  );

  setText("humanStatus", "NOT VERIFIED");
  setText("aiHuman", "Unverified");

  const ring = $("activityRing");

  if (ring) {
    ring.style.background =
      `conic-gradient(#ad80ef ${activity * 3.6}deg, #273449 0deg)`;
  }

  if (result.movementDetected) {
    setText("aiResult", "Movement signal detected");
    setText(
      "aiExplanation",
      "The ESP32 movement flag is active. Sensor activity has been reported."
    );
  } else {
    setText("aiResult", "No motion reported");
    setText(
      "aiExplanation",
      "The ESP32 reports no threshold crossing. Continue monitoring sensor readings."
    );
  }

  return result;
}

/* MAIN STATUS */

function updateDetection(status) {
  const event = $("event");

  setText("detectionStatus", status);

  if (/NO MOTION/i.test(status)) {
    setText(
      "detectionMessage",
      "No motion is currently reported by the sensor."
    );

    if (event) event.className = "event normal";

  } else if (/MOTION|DETECTED|ALERT|SOS/i.test(status)) {
    setText(
      "detectionMessage",
      "A sensor event has been reported. Further verification is required."
    );

    if (event) event.className = "event alert";

  } else {
    setText(
      "detectionMessage",
      "Latest status received from Firebase."
    );

    if (event) event.className = "event";
  }
}

/* EVENT HISTORY */

let lastFingerprint = "";
let historyCount = 0;

function addHistory(data) {
  const fingerprint = JSON.stringify({
    x: data.x,
    y: data.y,
    z: data.z,
    movement: data.movement,
    status: data.status,
    updatedAt: data.updatedAt
  });

  if (fingerprint === lastFingerprint) return;

  lastFingerprint = fingerprint;

  const tbody = $("historyRows");

  if (!tbody) return;

  if (historyCount === 0) {
    tbody.innerHTML = "";
  }

  historyCount++;

  const tr = document.createElement("tr");

  const values = [
    new Date().toLocaleTimeString("en-IN"),
    data.x ?? "--",
    data.y ?? "--",
    data.z ?? "--",
    data.movement ?? "--",
    data.status ?? "--"
  ];

  values.forEach(value => {
    const td = document.createElement("td");
    td.textContent = String(value);
    tr.appendChild(td);
  });

  tbody.prepend(tr);

  while (tbody.children.length > 30) {
    tbody.lastElementChild.remove();
  }
}

/* RECEIVE FIREBASE DATA */

setConnection("CONNECTING");

onValue(
  sensorRef,

  snapshot => {
    setConnection("CONNECTED");

    if (!snapshot.exists()) {
      setText("detectionStatus", "NO DATA");
      setText("detectionMessage", "No data found at rescue/status.");
      setText("receiverStatus", "WAITING");
      return;
    }

    const data = snapshot.val();

    console.log("Firebase data received:", data);

    // Sensor values
    setText("xValue", data.x ?? "--");
    setText("yValue", data.y ?? "--");
    setText("zValue", data.z ?? "--");

    // Detection status
    const status = String(data.status ?? "UNKNOWN");
    updateDetection(status);

    // Experimental AI analysis
    updateAI(data);

    // Database timestamp
    setText(
      "updatedAt",
      formatDatabaseTime(data.updatedAt)
    );

    // Browser receipt time
    setText(
      "lastReceived",
      new Date().toLocaleTimeString("en-IN")
    );

    // Add new event
    addHistory(data);
  },

  error => {
    console.error("Firebase error:", error);

    setConnection("ERROR");

    setText("detectionStatus", "DATABASE ERROR");
    setText("detectionMessage", error.message);
    setText("humanStatus", "NOT VERIFIED");
    setText("receiverStatus", "UNAVAILABLE");
  }
);

/* CLEAR HISTORY */

const clearButton = $("clearHistory");

if (clearButton) {
  clearButton.addEventListener("click", () => {
    historyCount = 0;
    lastFingerprint = "";

    const tbody = $("historyRows");

    if (tbody) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="empty">History cleared. Waiting for new data.</td></tr>';
    }
  });
}
