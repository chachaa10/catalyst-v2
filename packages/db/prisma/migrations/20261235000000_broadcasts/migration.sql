ALTER TABLE users ADD COLUMN announcement_email boolean NOT NULL DEFAULT false;
ALTER TABLE announcements
  ADD COLUMN important boolean NOT NULL DEFAULT false,
  ADD COLUMN audience_resolved boolean NOT NULL DEFAULT false,
  ADD COLUMN edited boolean NOT NULL DEFAULT false;
