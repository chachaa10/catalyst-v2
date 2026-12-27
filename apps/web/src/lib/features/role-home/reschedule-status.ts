export const rescheduleStatusLabel = (status: string | undefined) => {
  if (status === "approved") {
    return "Approved";
  }

  if (status === "alternative_proposed") {
    return "Alternative proposed";
  }

  if (status === "declined") {
    return "Declined";
  }

  if (status === "withdrawn") {
    return "Withdrawn";
  }

  if (status === "cancelled") {
    return "Cancelled";
  }

  return "Waiting for response";
};
