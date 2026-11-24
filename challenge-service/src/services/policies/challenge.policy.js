export const computeChallengePhase = (challenge) => {
  const today = new Date().toISOString().slice(0, 10);
  if (today < challenge.startDate) {
    return "upcoming";
  }
  if (today > challenge.endDate) {
    return "completed";
  }
  return "active";
};

export const serializeChallengeForCaller = (challenge, callerTenantId, participantCount = 0) => {
  const isOwner = challenge.tenantId === callerTenantId;
  const phase = computeChallengePhase(challenge);

  if (isOwner) {
    return {
      id: challenge.id,
      tenantId: challenge.tenantId,
      creatorUserId: challenge.creatorUserId,
      title: challenge.title,
      description: challenge.description,
      visibility: challenge.visibility,
      targetCount: challenge.targetCount,
      startDate: challenge.startDate,
      endDate: challenge.endDate,
      timezone: challenge.timezone,
      status: challenge.status,
      phase,
      participantCount,
      createdAt: challenge.createdAt,
      updatedAt: challenge.updatedAt,
    };
  }

  // Cross-tenant: Only public challenges are visible in summary form
  if (challenge.visibility === "public") {
    return {
      id: challenge.id,
      title: challenge.title,
      description: challenge.description,
      visibility: challenge.visibility,
      startDate: challenge.startDate,
      endDate: challenge.endDate,
      targetCount: challenge.targetCount,
      timezone: challenge.timezone,
      phase,
      participantCount,
    };
  }

  return null;
};
