
import { useState, type FormEvent } from "react";
import emailjs from "@emailjs/browser";
import { motion, AnimatePresence } from "motion/react";

import Reveal from "../Reveal";

// =================================
// Types
// =================================

interface ContactFormData {
  user_name: string;
  user_email: string;
  message: string;
}

interface SubmitStatus {
  type: "success" | "error";
  message: string;
}

// =================================
// Component
// =================================

export default function Contact() {
  const [formData, setFormData] = useState<ContactFormData>({
    user_name: "",
    user_email: "",
    message: "",
  });

  const [sending, setSending] = useState(false);

  const [submitStatus, setSubmitStatus] =
    useState<SubmitStatus | null>(null);

  // =================================
  // Handle Input Change
  // =================================

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // =================================
  // Submit Contact Form
  // =================================

  const handleContactSubmit = async (
    e: FormEvent<HTMLFormElement>,
  ) => {
    e.preventDefault();

    if (sending) return;

    setSending(true);
    setSubmitStatus(null);

    try {
      const serviceId = import.meta.env.VITE_EMAILJS_SERVICE_ID;
      const adminTemplateId = import.meta.env.VITE_EMAILJS_TEMPLATE_ID;
      const autoReplyTemplateId = import.meta.env.VITE_EMAILJS_AUTOREPLY_TEMPLATE_ID;
      const publicKey = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;

      if (
        !serviceId ||
        !adminTemplateId ||
        !autoReplyTemplateId ||
        !publicKey
      ) {
        throw new Error("EmailJS configuration is missing.");
      }

      const templateParams = {
        user_name: formData.user_name.trim(),
        user_email: formData.user_email.trim(),
        message: formData.message.trim(),
      };

      // =================================
      // 1. Send Email to Admin
      // =================================

      await emailjs.send(
        serviceId,
        adminTemplateId,
        templateParams,
        {
          publicKey,
        },
      );

      // =================================
      // 2. Send Auto Reply to User
      // =================================

      try {
        await emailjs.send(
          serviceId,
          autoReplyTemplateId,
          {
            user_name: formData.user_name.trim(),
            user_email: formData.user_email.trim(),
          },
          {
            publicKey,
          },
        );

        setSubmitStatus({
          type: "success",
          message:
            "Your message has been sent successfully! A confirmation email has been sent to your inbox.",
        });
      } catch (autoReplyError) {
        console.error("Auto Reply Email Error:", autoReplyError);

        setSubmitStatus({
          type: "success",
          message:
            "Your message has been received successfully! However, we couldn't send the confirmation email. Please check your email address.",
        });
      }

      setFormData({
        user_name: "",
        user_email: "",
        message: "",
      });

    } catch (error) {
      console.error("EmailJS Error:", error);

      setSubmitStatus({
        type: "error",
        message: "Failed to send your message. Please try again.",
      });
    } finally {
      setSending(false);
    }
  };

  // =================================
  // UI
  // =================================

  return (
    <section id="contact" className="py-20 md:py-28">
      <div className="px-6 md:px-16">

        {/* ================================= */}
        {/* Contact Header */}
        {/* ================================= */}

        <Reveal>
          <div className="mb-4 flex items-center gap-5">
            <div
              className="text-[11px] uppercase tracking-[0.35em] text-primary"
              style={{
                fontFamily: "'Barlow Condensed', sans-serif",
                fontWeight: 700,
              }}
            >
              CONTACT
            </div>

            <div className="h-px flex-1 bg-border" />
          </div>

          <h2
            className="
              mb-16 text-5xl font-black uppercase
              leading-none text-foreground md:text-7xl
            "
            style={{
              fontFamily: "'Big Shoulders Display', sans-serif",
            }}
          >
            GET IN
            <br />
            TOUCH!!
          </h2>
        </Reveal>

        {/* ================================= */}
        {/* Contact Content */}
        {/* ================================= */}

        <div className="grid gap-16 md:grid-cols-1 md:gap-24">

          {/* ================================= */}
          {/* Contact Information */}
          {/* ================================= */}

          <Reveal direction="left">
            <div>
              <div className="divide-y divide-border border-t border-border">

                {[
                  {
                    role: "PRESS",
                    email: "bluediamond.sajotan@gmail.com",
                  },
                  {
                    role: "GENERAL",
                    email: "bluediamond.sajotan@gmail.com",
                  },
                ].map((contact) => (
                  <div
                    key={contact.role}
                    className="
                      group flex flex-wrap items-center
                      justify-between gap-3 py-5
                    "
                  >
                    <span
                      className="
                        text-[11px] font-bold tracking-widest
                        text-muted-foreground
                      "
                      style={{
                        fontFamily: "'Barlow Condensed', sans-serif",
                      }}
                    >
                      {contact.role}
                    </span>

                    <a
                      href={`mailto:${contact.email}`}
                      className="
                        text-sm font-light text-foreground
                        transition-colors hover:text-primary
                      "
                    >
                      {contact.email}
                    </a>
                  </div>
                ))}

              </div>

              {/* Social Media */}

              <div className="mt-10 flex flex-wrap gap-3">
                {["INSTAGRAM", "YOUTUBE", "TIKTOK"].map((social) => (
                  <span
                    key={social}
                    className="
                      border border-border bg-transparent
                      px-4 py-2 text-[10px] font-black
                      tracking-widest text-muted-foreground
                    "
                    style={{
                      fontFamily: "'Barlow Condensed', sans-serif",
                    }}
                  >
                    {social}
                  </span>
                ))}
              </div>
            </div>
          </Reveal>

          {/* ================================= */}
          {/* Contact Form */}
          {/* ================================= */}

          <Reveal direction="right" delay={0.1}>
            <form
              onSubmit={handleContactSubmit}
              className="space-y-7"
            >

              {/* Name */}

              <div>
                <label
                  htmlFor="contact-name"
                  className="
                    mb-2 block text-[10px] font-bold
                    tracking-widest text-muted-foreground
                  "
                  style={{
                    fontFamily: "'Barlow Condensed', sans-serif",
                  }}
                >
                  NAME
                </label>

                <input
                  id="contact-name"
                  type="text"
                  name="user_name"
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={100}
                  value={formData.user_name}
                  onChange={handleChange}
                  placeholder="Your name"
                  disabled={sending}
                  className="
                    w-full border-b border-border
                    bg-transparent py-3 text-sm
                    text-foreground outline-none
                    transition-colors
                    placeholder:text-muted-foreground/40
                    focus:border-primary
                    disabled:opacity-50
                  "
                />
              </div>

              {/* Email */}

              <div>
                <label
                  htmlFor="contact-email"
                  className="
                    mb-2 block text-[10px] font-bold
                    tracking-widest text-muted-foreground
                  "
                  style={{
                    fontFamily: "'Barlow Condensed', sans-serif",
                  }}
                >
                  EMAIL
                </label>

                <input
                  id="contact-email"
                  type="email"
                  name="user_email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  value={formData.user_email}
                  onChange={handleChange}
                  placeholder="your@email.com"
                  disabled={sending}
                  className="
                    w-full border-b border-border
                    bg-transparent py-3 text-sm
                    text-foreground outline-none
                    transition-colors
                    placeholder:text-muted-foreground/40
                    focus:border-primary
                    disabled:opacity-50
                  "
                />
              </div>

              {/* Message */}

              <div>
                <label
                  htmlFor="contact-message"
                  className="
                    mb-2 block text-[10px] font-bold
                    tracking-widest text-muted-foreground
                  "
                  style={{
                    fontFamily: "'Barlow Condensed', sans-serif",
                  }}
                >
                  MESSAGE
                </label>

                <textarea
                  id="contact-message"
                  name="message"
                  rows={4}
                  required
                  minLength={5}
                  maxLength={3000}
                  value={formData.message}
                  onChange={handleChange}
                  placeholder="Tell us about your inquiry..."
                  disabled={sending}
                  className="
                    w-full resize-none border-b border-border
                    bg-transparent py-3 text-sm
                    text-foreground outline-none
                    transition-colors
                    placeholder:text-muted-foreground/40
                    focus:border-primary
                    disabled:opacity-50
                  "
                />
              </div>

              {/* ================================= */}
              {/* Success / Error Message */}
              {/* ================================= */}

              <AnimatePresence mode="wait">
                {submitStatus && (
                  <motion.div
                    key={submitStatus.type}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    role="status"
                    aria-live="polite"
                    className={`
                      border px-4 py-3 text-sm
                      ${
                        submitStatus.type === "success"
                          ? "border-blue-500/30 bg-blue-500/10 text-blue-400"
                          : "border-red-500/30 bg-red-500/10 text-red-400"
                      }
                    `}
                  >
                    {submitStatus.message}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* ================================= */}
              {/* Submit Button */}
              {/* ================================= */}

              <button
                type="submit"
                disabled={sending}
                className="
                  inline-flex items-center justify-center gap-3
                  bg-primary px-8 py-4 text-sm
                  font-black uppercase tracking-widest
                  text-primary-foreground transition-colors
                  duration-200 hover:bg-foreground
                  disabled:cursor-not-allowed disabled:opacity-50
                "
                style={{
                  fontFamily: "'Barlow Condensed', sans-serif",
                }}
              >
                {sending ? (
                  <>
                    <span
                      className="
                        h-4 w-4 animate-spin rounded-full
                        border-2 border-current border-t-transparent
                      "
                    />
                    SENDING...
                  </>
                ) : (
                  "SEND MESSAGE →"
                )}
              </button>

            </form>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
