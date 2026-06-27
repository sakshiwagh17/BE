import React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  FaBrain,
  FaUserCircle,
  FaSignOutAlt,
  FaSignInAlt,
  FaUserPlus,
} from "react-icons/fa";

function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const hideNavbar =
    location.pathname === "/login" ||
    location.pathname === "/signup";

  if (hideNavbar) return null;

  return (
    <nav className="fixed top-0 left-0 w-full z-50 backdrop-blur-xl bg-slate-950/80 border-b border-slate-700 shadow-lg">

      <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">

        {/* Logo */}

        <Link
          to="/"
          className="flex items-center gap-3"
        >
          <div className="bg-cyan-500 p-2 rounded-xl shadow-lg">

            <FaBrain
              size={22}
              className="text-white"
            />

          </div>

          <div>

            <h1 className="text-xl font-bold text-white">
              TraitSense 
            </h1>

            <p className="text-xs text-slate-400">
              Personality Trait Prediction
            </p>

          </div>
        </Link>

        {/* Right Section */}

        <div className="flex items-center gap-3">

          {isAuthenticated ? (
            <>
              <div className="flex items-center gap-2 bg-slate-800 px-4 py-2 rounded-xl">

                <FaUserCircle
                  size={22}
                  className="text-cyan-400"
                />

                <div>

                  <p className="text-white text-sm font-semibold">
                    {user?.name}
                  </p>

                  

                </div>

              </div>

              <button
                onClick={handleLogout}
                className="flex items-center gap-2 bg-red-500 hover:bg-red-600 transition px-4 py-2 rounded-xl text-white"
              >
                <FaSignOutAlt />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="flex items-center gap-2 px-4 py-2 border border-cyan-500 rounded-xl text-cyan-400 hover:bg-cyan-500 hover:text-white transition"
              >
                <FaSignInAlt />
                Login
              </Link>

              <Link
                to="/signup"
                className="flex items-center gap-2 bg-cyan-500 hover:bg-cyan-600 px-4 py-2 rounded-xl text-white transition"
              >
                <FaUserPlus />
                Sign Up
              </Link>
            </>
          )}

        </div>

      </div>
    </nav>
  );
}

export default Navbar;