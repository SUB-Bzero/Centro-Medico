import { useState, useEffect } from "react";
import { decryptPHI } from "../utils/security";

interface DecryptedTextProps {
  text?: string;
  fallback?: string;
  className?: string;
}

export default function DecryptedText({ text, fallback = "N/A", className = "" }: DecryptedTextProps) {
  const [decrypted, setDecrypted] = useState<string>("Decrypting...");

  useEffect(() => {
    let active = true;
    const process = async () => {
      if (!text) {
        setDecrypted(fallback);
        return;
      }
      const result = await decryptPHI(text);
      if (active) setDecrypted(result);
    };
    process();
    return () => { active = false; };
  }, [text, fallback]);

  return <span className={className}>{decrypted}</span>;
}
