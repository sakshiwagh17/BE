import React from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";



import SelectionPage from "./components/SelectionPage";
import UploadPage from "./components/UploadVideo";
import ResultPage from "./components/ResultPage";
import NavBar from "./components/Navbar";
import Login from "./pages/Login";
import Signup from "./pages/SignUp";
import ProtectedRoute from "./components/ProtectedRoute";

function App() {
  return (
    <Router>
      <NavBar />

      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <SelectionPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/select"
          element={
            <ProtectedRoute>
              <SelectionPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/upload"
          element={
            <ProtectedRoute>
              <UploadPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/result"
          element={
            <ProtectedRoute>
              <ResultPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

export default App;