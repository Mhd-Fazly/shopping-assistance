# Shopping Assistance App

A PickMe-style shopping assistance monolith application built with **Spring Boot**, **MySQL**, and **React Native (Expo)**. Customers can request someone to shop and deliver items for them, track item-by-item progress live, and confirm delivery with a 4-digit PIN.

## Tech Stack

- **Backend:** Java 21, Spring Boot 3.4.1, Spring Data JPA (Hibernate), Maven
- **Database:** MySQL (`shopping_assistance`)
- **Mobile App:** React Native (Expo)

## Project Structure

```text
shopping-assistance-mysql/
├── backend/       # Spring Boot REST API & MySQL integration
├── mobile-app/    # React Native (Expo) mobile application
├── .gitignore
└── README.md
```

## Key Features

- **Role-Based Auth & Profiles:** Customer and Rider accounts with MySQL-persisted profiles (phone, address, label, delivery notes, preferred payment, vehicle info, and service area). Includes a backend `POST /api/auth/google` endpoint ready for a Google OAuth Client ID.
- **Smart Order & Shopping Flow:**
  - Live item-by-item checklist cycling through **To Buy → Bought → Out of Stock**.
  - Scheduled delivery slots (*Deliver Now*, *Today 2:00 PM*, *Today 6:00 PM*, *Tomorrow Morning*).
  - Cancel non-delivered orders with a reason.
  - One-tap reorder for past or cancelled orders.
- **Billing & Earnings:** Riders enter the actual receipt total (`Actual Bill + Delivery Fee` for Cash on Delivery) and track **Today**, **7 Days**, and **All Time** earnings.
- **Trust & Live Updates:**
  - Random **4-digit Delivery PIN (OTP)** required to mark an order as `DELIVERED`.
  - One-tap quick rider status notes (*At the store*, *In checkout queue*, *On the way*, *Outside your gate*).
  - **1–5 star ratings** for both customers and riders, averaged on the profile screen.

## Prerequisites

- **Java 21** and **Maven**
- **MySQL** running locally on Windows
- **Node.js** and **Expo Go** on your phone (or an emulator)

## Setup & How to Run

### 1. Database Setup
Make sure your **MySQL** service is running, then create the database if it doesn't exist yet:

```sql
CREATE DATABASE IF NOT EXISTS shopping_assistance;
```

Check `backend/src/main/resources/application.properties` and update your MySQL username and password if needed.

### 2. Start the Backend (Terminal 1)
From the project root folder:

```powershell
cd backend
mvn spring-boot:run
```

The API will start on `http://localhost:8080`.

### 3. Configure the Mobile App API URL
Make sure your phone and computer are on the **same Wi-Fi network**. Update the API base URL in your `mobile-app` config to your computer's local IPv4 address (for example, `http://192.168.74.39:8080`). You can find your current IP by running `ipconfig` in PowerShell.

### 4. Start the Mobile App (Terminal 2)
Open a new terminal in the project root folder:

```powershell
cd mobile-app
npm install
npx expo start
```

Scan the QR code with **Expo Go** to launch the app.

## Core API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `PUT` | `/api/auth/{id}/profile` | Update customer or rider profile in MySQL |
| `POST` | `/api/auth/google` | Google Sign-In endpoint (requires OAuth Client ID) |
| `PATCH` | `/api/requests/{id}/bill` | Record actual receipt bill amount |
| `PATCH` | `/api/requests/{id}/items-progress` | Update item checklist status |
| `PATCH` | `/api/requests/{id}/note` | Send a quick rider status note |
| `PATCH` | `/api/requests/{id}/cancel` | Cancel an order with a reason |
| `POST` | `/api/requests/{id}/reorder` | Duplicate a past/cancelled order |
| `PATCH` | `/api/requests/{id}/deliver` | Complete delivery using the 4-digit PIN |
| `PATCH` | `/api/requests/{id}/rate` | Submit a 1–5 star rating |

## Troubleshooting

- **500 Internal Server Error on Register (`password_hash` mismatch):** If your old `users` table has a conflicting `password` / `password_hash` column, drop the `users` table in MySQL (`DROP TABLE IF EXISTS users;`) and restart Spring Boot so Hibernate recreates it cleanly.
- **Mobile app cannot reach backend:** Verify both devices are on the same Wi-Fi, Windows Firewall allows port `8080`, and the IPv4 address in the mobile app matches `ipconfig`.