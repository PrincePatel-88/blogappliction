import { Navigate, Route, Routes } from "react-router-dom";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import AIWriter from "./pages/AIWriter";
import Ask from "./pages/Ask";
import Login from "./pages/Login";
import MyPosts from "./pages/MyPosts";
import PostDetail from "./pages/PostDetail";
import PostForm from "./pages/PostForm";
import PostList from "./pages/PostList";
import Profile from "./pages/Profile";
import Saved from "./pages/Saved"; 
import Signup from "./pages/Signup";
import UserProfile from "./pages/UserProfile";
import Users from "./pages/Users";
import Recommend from "./pages/Recommend";

export default function App() {
  return (
    <>
      <Navbar />

      <Routes>
        {/* ---------- Public ---------- */}
        <Route path="/" element={<PostList />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/users/:id" element={<UserProfile />} />

        {/* ---------- Protected: login required ---------- */}
        <Route element={<ProtectedRoute />}>
          <Route path="/users" element={<Users />} />
          <Route path="/saved" element={<Saved />} /> 
          <Route path="/profile" element={<Profile />} />
          <Route path="/my-posts" element={<MyPosts />} />
          <Route path="/posts/new" element={<PostForm />} />
          <Route path="/posts/:slug/edit" element={<PostForm />} />
          <Route path="/ask" element={<Ask />} />
          <Route path="/ai-writer" element={<AIWriter />} />
          <Route path="/recommend" element={<Recommend />} />
        </Route>

        {/* ---------- Public: post detail ---------- */}
        <Route path="/posts/:slug" element={<PostDetail />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}