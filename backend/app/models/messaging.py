from app.extensions import db


class Conversation(db.Model):
    """One thread per listing and enquiring user. The owner is stored so the thread survives a
    listing being reassigned to another agent."""

    __tablename__ = "conversations"
    __table_args__ = (
        db.UniqueConstraint("listing_id", "renter_id", name="uq_conversations_listing_renter"),
        db.CheckConstraint("renter_id <> owner_id", name="two_people"),
    )

    id = db.Column(db.Integer, primary_key=True)
    listing_id = db.Column(
        db.Integer, db.ForeignKey("listings.id", ondelete="CASCADE"), nullable=False, index=True
    )
    renter_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    owner_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, server_default=db.func.now())
    last_message_at = db.Column(
        db.DateTime(timezone=True), nullable=False, server_default=db.func.now(), index=True
    )

    listing = db.relationship("Listing")
    renter = db.relationship("User", foreign_keys=[renter_id])
    owner = db.relationship("User", foreign_keys=[owner_id])


class Message(db.Model):
    __tablename__ = "messages"
    __table_args__ = (
        db.CheckConstraint("char_length(body) BETWEEN 1 AND 2000", name="body_length"),
        db.Index("ix_messages_conversation_id_id", "conversation_id", "id"),
    )

    id = db.Column(db.Integer, primary_key=True)
    conversation_id = db.Column(
        db.Integer, db.ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False
    )
    sender_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    body = db.Column(db.Text, nullable=False)
    read_at = db.Column(db.DateTime(timezone=True))
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, server_default=db.func.now())

    conversation = db.relationship("Conversation", backref=db.backref("messages", lazy="dynamic"))
    sender = db.relationship("User")
