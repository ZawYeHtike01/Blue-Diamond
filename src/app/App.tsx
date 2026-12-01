import {
  useState,
  createContext,
  useContext,
  useEffect,
  useCallback,
} from "react";

import type {
  ReactNode,
  Dispatch,
  SetStateAction,
} from "react";

import type {
  QueryDocumentSnapshot,
  DocumentData,
} from "firebase/firestore";

import { CssBaseline } from "@mui/material";

import {
  RouterProvider,
  createHashRouter,
} from "react-router-dom";

import {
  onAuthStateChanged,
  type User,
} from "firebase/auth";

import {
  collection,
  onSnapshot,
  query,
  orderBy,
  Timestamp,
} from "firebase/firestore";

import Home from "./pages/home";
import Template from "./template";
import AdminHome from "./admin/Admn_home";
import Login from "./admin/Login";
import ProtectedRoute from "../ProtecedRoute";
import AddLunchEvent from "./addLunchEvent";
import LunchEventList from "./admin/lunchEventList";
import AddNews from "./admin/addNews";
import NewsList from "./admin/newsList";
import NewsUpdate from "./admin/newsupdate";

import NewsDetails from "./pages/viewDetails";
import SongRequest from "./pages/songRequest";
import LunchMusicRequestList from "./admin/LunchMusicRequestList";

import MemberNoteAdd from "./admin/MemberNoteAdd";
import MemberNoteList from "./admin/MemberNoteList";
import MemberNoteUpdate from "./admin/MemberNoteUpdate";

import GlobalLoader from "./components/main_components/GlobalLoader";

import { auth, db } from "../firebase/firebase";


// =================================
// Types
// =================================

export interface LunchEvent {
  id: string;
  date: string;
  songName: string;
  artistName: string;
  remark?: string;
}

export interface NewsItem {
  id: string;
  title: string;
  details: string;
  author: string;
  authorUid: string;
  imageUrl: string;
  imageFileId: string;
  createdAt: Date | null;
  updatedAt?: Date | null;
}

export interface MemberNote {
  id: string;
  name: string;
  since: string;
  type: "部長" | "副部長" | "Member";
  tag: "Guitar" | "Piano" | "Drum" | "Vocalist";
  imageUrl: string;
  imageFileId?: string;
  note: string;
  createdAt: Timestamp | null;
}

// =================================
// Global Loading Types
// =================================

type AppContextType = {
  // Event Date
  eventDate: Date;
  setEventDate: Dispatch<SetStateAction<Date>>;

  // Global Message
  globalMsg: string | null;
  setGlobalMsg: Dispatch<SetStateAction<string | null>>;

  // Authentication
  user: User | null;
  setUser: Dispatch<SetStateAction<User | null>>;

  // Global Loading
  isLoading: boolean;
  loadingText: string;
  showLoading: (message?: string) => void;
  hideLoading: () => void;

  // Weekly Events
  weeklyEvents: LunchEvent[];
  setWeeklyEvents: Dispatch<SetStateAction<LunchEvent[]>>;

  // News Global State
  news: NewsItem[];
  setNews: Dispatch<SetStateAction<NewsItem[]>>;

  lastNewsDoc: QueryDocumentSnapshot<DocumentData> | null;
  setLastNewsDoc: Dispatch<
    SetStateAction<QueryDocumentSnapshot<DocumentData> | null>
  >;

  hasMoreNews: boolean;
  setHasMoreNews: Dispatch<SetStateAction<boolean>>;

  newsLoaded: boolean;
  setNewsLoaded: Dispatch<SetStateAction<boolean>>;

  resetNewsCache: () => void;

  // Member Notes Global State
  memberNotes: MemberNote[];
  setMemberNotes: Dispatch<SetStateAction<MemberNote[]>>;

  memberNotesLoading: boolean;
  setMemberNotesLoading: Dispatch<SetStateAction<boolean>>;
};

// =================================
// Context
// =================================

const AppContext = createContext<AppContextType | null>(null);

// =================================
// Routes
// =================================

const routes = [
  {
    path: "/login",
    element: <Login />,
  },

  {
    path: "/",
    element: <Template />,
    children: [
      {
        index: true,
        element: <Home />,
      },

      {
        path: "/admin",
        element: (
          <ProtectedRoute>
            <AdminHome />
          </ProtectedRoute>
        ),
      },

      {
        path: "/admin/musicrequestlist",
        element: (
          <ProtectedRoute>
            <LunchMusicRequestList />
          </ProtectedRoute>
        ),
      },

      {
        path: "/songrequest",
        element: <SongRequest />,
      },

      {
        path: "/admin/luncheventlist/submit",
        element: (
          <ProtectedRoute>
            <AddLunchEvent />
          </ProtectedRoute>
        ),
      },

      {
        path: "/admin/luncheventlist",
        element: (
          <ProtectedRoute>
            <LunchEventList />
          </ProtectedRoute>
        ),
      },

      {
        path: "/admin/addnews",
        element: (
          <ProtectedRoute>
            <AddNews />
          </ProtectedRoute>
        ),
      },

      {
        path: "/admin/newslist",
        element: (
          <ProtectedRoute>
            <NewsList />
          </ProtectedRoute>
        ),
      },

      {
        path: "/admin/newsupdate/:id",
        element: (
          <ProtectedRoute>
            <NewsUpdate />
          </ProtectedRoute>
        ),
      },

      // Member Note List
      {
        path: "/admin/membernotelist",
        element: (
          <ProtectedRoute>
            <MemberNoteList />
          </ProtectedRoute>
        ),
      },

      // Member Note Add
      {
        path: "/admin/membernotelist/submit",
        element: (
          <ProtectedRoute>
            <MemberNoteAdd />
          </ProtectedRoute>
        ),
      },

      // Member Note Update
      {
        path: "/admin/member-notes/edit/:id",
        element: (
          <ProtectedRoute>
            <MemberNoteUpdate />
          </ProtectedRoute>
        ),
      },

      {
        path: "/admin/newdetails/:id",
        element: <NewsDetails />,
      },
      
    ],
  },
];

// =================================
// Router
// =================================

const router = createHashRouter(routes);

// =================================
// useApp Hook
// =================================

export function useApp(): AppContextType {
  const context = useContext(AppContext);

  if (!context) {
    throw new Error(
      "useApp must be used inside AppContext.Provider",
    );
  }

  return context;
}

// =================================
// App Component
// =================================

function App() {
  // =================================
  // Event Date
  // =================================

  const [eventDate, setEventDate] = useState(new Date());

  // =================================
  // Global Message
  // =================================

  const [globalMsg, setGlobalMsg] = useState<string | null>(null);

  // =================================
  // Authentication
  // =================================

  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  // =================================
  // Global Action Loading
  // =================================

  const [isLoading, setIsLoading] = useState(false);
  const [loadingText, setLoadingText] = useState("PLEASE WAIT...");

  const showLoading = useCallback(
    (message = "PLEASE WAIT...") => {
      setLoadingText(message);
      setIsLoading(true);
    },
    [],
  );

  const hideLoading = useCallback(() => {
    setIsLoading(false);
  }, []);

  // =================================
  // Weekly Events
  // =================================

  const [weeklyEvents, setWeeklyEvents] = useState<LunchEvent[]>([]);

  // =================================
  // Member Notes Global State
  // =================================

  const [memberNotes, setMemberNotes] = useState<MemberNote[]>([]);
  const [memberNotesLoading, setMemberNotesLoading] = useState(true);

  // =================================
  // News Cache and Pagination State
  // =================================

  const [news, setNews] = useState<NewsItem[]>([]);

  const [lastNewsDoc, setLastNewsDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  const [hasMoreNews, setHasMoreNews] = useState(true);
  const [newsLoaded, setNewsLoaded] = useState(false);

  // =================================
  // Fetch Member Notes Globally
  // =================================

  useEffect(() => {
    const membersQuery = query(
      collection(db, "memberNotes"),
      orderBy("createdAt", "desc"),
    );

    const unsubscribe = onSnapshot(
      membersQuery,
      (snapshot) => {
        const members: MemberNote[] = snapshot.docs.map((item) => {
          const value = item.data();

          return {
            id: item.id,
            name: value.name ?? "",
            since: value.since ?? "",
            type: value.type ?? "Member",
            tag: value.tag ?? "Guitar",
            imageUrl: value.imageUrl ?? "",
            imageFileId: value.imageFileId ?? "",
            note: value.note ?? "",
            createdAt:
              value.createdAt instanceof Timestamp
                ? value.createdAt
                : null,
          };
        });

        setMemberNotes(members);
        setMemberNotesLoading(false);
      },
      (error) => {
        console.error("Member Notes Error:", error);
        setMemberNotesLoading(false);
      },
    );

    return () => unsubscribe();
  }, []);

  // =================================
  // Reset News Cache
  // =================================

  const resetNewsCache = useCallback(() => {
    setNews([]);
    setLastNewsDoc(null);
    setHasMoreNews(true);
    setNewsLoaded(false);
  }, []);

  // =================================
  // Firebase Authentication Listener
  // =================================

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (currentUser) => {
        setUser(currentUser);
        setAuthChecked(true);
      },
      (error) => {
        console.error("Authentication Error:", error);
        setAuthChecked(true);
      },
    );

    return unsubscribe;
  }, []);

  // =================================
  // Initial Loading Condition
  // =================================

  const initialLoading = !authChecked || memberNotesLoading;

  // =================================
  // Context Provider
  // =================================

  return (
    <AppContext.Provider
      value={{
        // Event Date
        eventDate,
        setEventDate,

        // Global Message
        globalMsg,
        setGlobalMsg,

        // Authentication
        user,
        setUser,

        // Global Loading
        isLoading,
        loadingText,
        showLoading,
        hideLoading,

        // Weekly Events
        weeklyEvents,
        setWeeklyEvents,

        // News
        news,
        setNews,
        lastNewsDoc,
        setLastNewsDoc,
        hasMoreNews,
        setHasMoreNews,
        newsLoaded,
        setNewsLoaded,
        resetNewsCache,

        // Member Notes
        memberNotes,
        setMemberNotes,
        memberNotesLoading,
        setMemberNotesLoading,
      }}
    >
      <CssBaseline />

      <RouterProvider router={router} />

      {/* Initial Website Loader */}
      {initialLoading && (
        <GlobalLoader initial />
      )}

      {/* Global CRUD / Upload Loader */}
      {!initialLoading && isLoading && (
        <GlobalLoader message={loadingText} />
      )}
    </AppContext.Provider>
  );
}

export default App;