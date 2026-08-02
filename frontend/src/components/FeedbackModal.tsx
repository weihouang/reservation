import "./FeedbackModal.css";

interface FeedbackModalProps {
  open: boolean;
  type: "success" | "error";
  title: string;
  message: string;
  onClose: () => void;
}

export function FeedbackModal({
  open,
  type,
  title,
  message,
  onClose,
}: FeedbackModalProps) {
  if (!open) return null;

  return (
    <div className="feedback-modal" role="dialog" aria-modal="true">
      <button
        type="button"
        className="feedback-modal__backdrop"
        aria-label="Close"
        onClick={onClose}
      />
      <div className={`feedback-modal__panel feedback-modal__panel--${type}`}>
        <div className="feedback-modal__icon" aria-hidden>
          {type === "success" ? "✓" : "!"}
        </div>
        <h3 className="feedback-modal__title">{title}</h3>
        <p className="feedback-modal__message">{message}</p>
        <button type="button" className="feedback-modal__btn" onClick={onClose}>
          確定
        </button>
      </div>
    </div>
  );
}
