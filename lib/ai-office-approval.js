// Pure domain helpers. Persistence, verified actor authorization and execution
// must be implemented by server endpoints before this module is exposed.
export const proposalTypes = Object.freeze({
  task_create:'tasks', schedule_create:'schedule', drive_organize:'drive',
  material_summary:'summaries', exam_module:'exam_prep', daily_report:'reports'
});

export function createProposal({id,classId,type,payload,actorId,now}) {
  if (![id,classId,actorId,now].every(v=>typeof v==='string' && v.trim()) ||
      !Object.hasOwn(proposalTypes,type) || !payload || typeof payload!=='object' || Array.isArray(payload)) {
    throw new Error('invalid_proposal');
  }
  return {id,classId,type,payload:structuredClone(payload),createdBy:actorId,
    createdAt:now,status:'pending',revision:0};
}

// actor must be resolved from verified server-side identity and membership,
// never from the request body. Persist proposal and event atomically with revision check.
export function reviewProposal({proposal,actor,decision,reason='',now,settings}) {
  if (!proposal || proposal.status!=='pending') throw new Error('not_pending');
  if (!actor?.uid || actor.classId!==proposal.classId || actor.canReview!==true) throw new Error('forbidden');
  if (!['approved','rejected'].includes(decision)) throw new Error('invalid_decision');
  if (decision==='approved' && (!settings?.enabled || settings.permissions?.[proposalTypes[proposal.type]]!==true)) throw new Error('ai_disabled');
  const next={...proposal,status:decision,reviewedBy:actor.uid,reviewedAt:now,
    reviewReason:String(reason).slice(0,1000),revision:proposal.revision+1};
  return {proposal:next,event:{classId:proposal.classId,proposalId:proposal.id,
    actorId:actor.uid,action:'proposal_'+decision,at:now,revision:next.revision}};
}
// Approval alone does not execute a proposal. Future execution must recheck
// current permissions and membership, validate payload, and use idempotency.
