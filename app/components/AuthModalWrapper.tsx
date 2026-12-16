"use client";

import React from "react";
import { useAuth } from "@/app/context/AuthContext";
import SignupModal from "./SignupModal";

export default function AuthModalWrapper() {
  const { isAuthModalOpen, closeAuthModal, authModalMode, authPromptMessage } = useAuth();

  return (
    <SignupModal
      isOpen={isAuthModalOpen}
      onClose={closeAuthModal}
      initialMode={authModalMode}
      promptMessage={authPromptMessage}
    />
  );
}

