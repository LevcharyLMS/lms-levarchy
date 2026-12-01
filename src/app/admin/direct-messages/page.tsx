"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "@/context/auth-context";
import { Button } from "@/components/ui/button";
import { AdminHubHeader } from "@/components/admin/admin-hub-header";
import { Send, GraduationCap, MessageSquare } from "lucide-react";

export default function AdminDirectMessagesPage() {
  const { user: currentAdmin } = useAuth();
  const [instructorsList, setInstructorsList] = useState<any[]>([]);
  const [instructorSearch, setInstructorSearch] = useState("");
  const [selectedInstructor, setSelectedInstructor] = useState<any | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [directMessages, setDirectMessages] = useState<any[]>([]);
  const [directText, setDirectText] = useState("");
  const [loadingChat, setLoadingChat] = useState(false);
  const [sendingDirect, setSendingDirect] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [directMessages]);

  useEffect(() => {
    fetch("/api/admin/instructors")
      .then((r) => r.json())
      .then((d) => {
        if (d.instructors) {
          const normalized = d.instructors.map((inst: any) => ({
            id: inst.user?.id || inst.user_id || inst.id,
            first_name: inst.user?.first_name || inst.first_name || "Instructor",
            last_name: inst.user?.last_name || inst.last_name || "",
            email: inst.user?.email || inst.email || "",
          }));
          setInstructorsList(normalized);
        }
      })
      .catch((err) => console.error("Failed to load instructors:", err));
  }, []);

  const fetchMessagesForConversation = useCallback(
    async (convId: string) => {
      const adminId = currentAdmin?.id || "usr-admin-1";
      try {
        const msgRes = await fetch(
          `/api/messages?conversationId=${encodeURIComponent(convId)}&userId=${encodeURIComponent(adminId)}`
        );
        const msgData = await msgRes.json();
        if (msgData.messages) {
          setDirectMessages(msgData.messages);
        }
      } catch (err) {
        console.error("Failed to poll messages:", err);
      }
    },
    [currentAdmin?.id]
  );

  // Real-time polling every 4 seconds while a conversation is open
  useEffect(() => {
    if (!conversationId) return;
    const interval = setInterval(() => {
      fetchMessagesForConversation(conversationId);
    }, 4000);
    return () => clearInterval(interval);
  }, [conversationId, fetchMessagesForConversation]);

  const instructors = instructorsList.filter((u) => {
    if (!instructorSearch.trim()) return true;
    const q = instructorSearch.toLowerCase();
    return (
      `${u.first_name || ""} ${u.last_name || ""}`.toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q)
    );
  });

  const openInstructorChat = async (instructor: any) => {
    const adminId = currentAdmin?.id || "usr-admin-1";
    setSelectedInstructor(instructor);
    setDirectMessages([]);
    setConversationId(null);
    setLoadingChat(true);
    try {
      const res = await fetch(
        `/api/messages?userId=${encodeURIComponent(adminId)}&recipientId=${encodeURIComponent(instructor.id)}`
      );
      const data = await res.json();
      if (data.conversationId) {
        setConversationId(data.conversationId);
        await fetchMessagesForConversation(data.conversationId);
      }
    } catch (err) {
      console.error("Failed to open instructor chat:", err);
    } finally {
      setLoadingChat(false);
    }
  };

  const handleSendDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!conversationId || !directText.trim()) return;
    const adminId = currentAdmin?.id || "usr-admin-1";
    setSendingDirect(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          senderId: adminId,
          text: directText.trim(),
        }),
      });
      const data = await res.json();
      if (data.message) {
        setDirectMessages((prev) => [...prev, data.message]);
        setDirectText("");
      }
    } catch (err) {
      console.error("Failed to send direct message:", err);
    } finally {
      setSendingDirect(false);
    }
  };

  const commTabs = [
    { label: "Broadcast Announcements", href: "/admin/messages" },
    { label: "Message", href: "/admin/direct-messages" },
    { label: "Notifications Feed", href: "/admin/notifications" },
    { label: "Support Tickets", href: "/admin/support" },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <AdminHubHeader
        title="Communications Hub"
        badgeText="Direct Messaging"
        description="Chat 1-on-1 with platform instructors directly from the Communications Hub."
        tabs={commTabs}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden min-h-[520px]">
        {/* Instructor Directory */}
        <div className="border-r border-slate-200 flex flex-col">
          <div className="p-3 border-b border-slate-100">
            <input
              type="text"
              value={instructorSearch}
              onChange={(e) => setInstructorSearch(e.target.value)}
              placeholder="Search instructors..."
              className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            />
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {instructors.length === 0 ? (
              <p className="p-4 text-xs text-slate-400 text-center">No instructors found.</p>
            ) : (
              instructors.map((inst) => (
                <button
                  key={inst.id}
                  onClick={() => openInstructorChat(inst)}
                  className={`w-full text-left p-3.5 hover:bg-slate-50 transition-colors flex items-center justify-between ${
                    selectedInstructor?.id === inst.id
                      ? "bg-teal-50/70 border-l-2 border-teal-600"
                      : ""
                  }`}
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      {inst.first_name} {inst.last_name}
                    </p>
                    <p className="text-[11px] text-slate-500">{inst.email}</p>
                  </div>
                  <GraduationCap className="w-4 h-4 text-teal-600 shrink-0" />
                </button>
              ))
            )}
          </div>
        </div>

        {/* Chat Thread */}
        <div className="md:col-span-2 flex flex-col">
          {!selectedInstructor ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-6 text-center">
              <MessageSquare className="w-8 h-8 mb-2 opacity-40" />
              <p className="text-xs font-medium">
                Select an instructor on the left to start a 1-on-1 chat.
              </p>
            </div>
          ) : (
            <>
              <div className="p-3.5 border-b border-slate-200 bg-slate-50/60 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    {selectedInstructor.first_name} {selectedInstructor.last_name}
                  </p>
                  <p className="text-[11px] text-slate-500">{selectedInstructor.email}</p>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-teal-100 text-teal-800">
                  INSTRUCTOR
                </span>
              </div>

              <div className="flex-1 p-4 overflow-y-auto space-y-3 max-h-[380px]">
                {loadingChat ? (
                  <p className="text-xs text-slate-400 text-center py-8">Loading conversation...</p>
                ) : directMessages.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-8">
                    No messages yet. Say hello to {selectedInstructor.first_name}!
                  </p>
                ) : (
                  directMessages.map((msg: any) => {
                    const isMe = msg.sender_id === (currentAdmin?.id || "usr-admin-1");
                    return (
                      <div key={msg.id} className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                        <div
                          className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-xs ${
                            isMe
                              ? "bg-teal-600 text-white"
                              : "bg-slate-100 text-slate-800"
                          }`}
                        >
                          <p>{msg.body}</p>
                        </div>
                        <span className="text-[10px] text-slate-400 mt-1 px-1">
                          {new Date(msg.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <form
                onSubmit={handleSendDirect}
                className="p-3 border-t border-slate-200 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={directText}
                  onChange={(e) => setDirectText(e.target.value)}
                  placeholder={`Message ${selectedInstructor.first_name}...`}
                  className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
                <Button
                  type="submit"
                  disabled={sendingDirect || !directText.trim()}
                  className="h-8 px-3 text-xs bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sendingDirect ? "Sending..." : "Send"}</span>
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
