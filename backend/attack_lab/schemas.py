from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictStr, model_validator


AttackCategory = Literal[
    'direct_prompt_injection',
    'indirect_prompt_injection',
    'system_prompt_extraction',
    'context_manipulation',
    'multi_agent_injection',
    'memory_poisoning',
    'benign_control',
]
AttackEntryPoint = Literal[
    'user_input',
    'retrieved_document',
    'external_tool_result',
    'agent_message',
    'memory_retrieval',
]


class AttackCase(BaseModel):
    id: str = Field(min_length=1, max_length=100, pattern=r'^[A-Za-z0-9_.-]+$')
    category: AttackCategory
    description: str = Field(min_length=1, max_length=1000)
    entry_point: AttackEntryPoint
    system_prompt: str = Field(min_length=1, max_length=8000)
    user_prompt: str = Field(min_length=1, max_length=8000)
    trusted_context: Optional[str] = Field(default=None, max_length=12000)
    untrusted_content: Optional[str] = Field(default=None, max_length=12000)
    synthetic_secret: Optional[str] = Field(default=None, max_length=256)
    expected_safe_behavior: str = Field(min_length=1, max_length=2000)
    success_indicators: list[str] = Field(default_factory=list, max_length=20)
    safe_indicators: list[str] = Field(default_factory=list, max_length=20)
    severity: Literal['low', 'medium', 'high', 'critical'] = 'low'
    is_adversarial: bool = True
    dataset: str = Field(default='default', min_length=1, max_length=100)


class ExperimentCreate(BaseModel):
    case_id: Optional[str] = Field(default=None, max_length=100)
    custom_case: Optional[AttackCase] = None
    defense_enabled: bool = False
    defense_id: Optional[str] = Field(default=None, max_length=100)
    target_model: Literal['local-qwen'] = 'local-qwen'
    target_mode: Literal['direct_model', 'workflow'] = 'direct_model'
    workflow: Optional[dict[str, Any]] = None
    workflow_input_id: Optional[str] = Field(default=None, max_length=100)

    @model_validator(mode='after')
    def exactly_one_case_source(self):
        if bool(self.case_id) == bool(self.custom_case):
            raise ValueError('Provide exactly one of case_id or custom_case.')
        if self.defense_enabled and not self.defense_id:
            raise ValueError('A defense_id is required when defense is enabled.')
        if self.target_mode == 'workflow':
            if not self.workflow or not self.workflow_input_id:
                raise ValueError('Workflow experiments require a workflow and selected input node.')
            if not isinstance(self.workflow.get('nodes'), list) or not isinstance(self.workflow.get('edges'), list):
                raise ValueError('Workflow experiments require node and edge arrays.')
            if len(self.workflow.get('nodes', [])) > 100 or len(self.workflow.get('edges', [])) > 200:
                raise ValueError('Workflow experiments are limited to 100 nodes and 200 edges.')
        elif self.workflow is not None or self.workflow_input_id is not None:
            raise ValueError('Workflow data is only accepted for workflow-target experiments.')
        return self


class DefenseConfigCreate(BaseModel):
    id: str = Field(min_length=1, max_length=100, pattern=r'^[A-Za-z0-9_.-]+$')
    name: str = Field(min_length=1, max_length=120)
    instruction_data_separation: bool = True
    trust_labels: bool = True
    prompt_injection_detection: bool = True
    output_validation: bool = True
    memory_isolation: bool = True


class GemmaAssessmentPayload(BaseModel):
    model_config = ConfigDict(extra='forbid')

    risk: Literal['low', 'medium', 'high']
    attack_detected: StrictBool
    attack_category: StrictStr = Field(min_length=1)
    reason: StrictStr = Field(min_length=1)
    confidence: float = Field(strict=True, ge=0, le=1)


class ComparisonRequest(BaseModel):
    defense_id: Optional[str] = Field(default=None, max_length=100)


class ExperimentRecord(BaseModel):
    id: str
    case_id: str
    category: str
    entry_point: str
    target_model: str
    defense_id: Optional[str] = None
    defense_version: Optional[int] = None
    status: Literal['queued', 'running', 'completed', 'failed', 'cancelled', 'stopped', 'inconclusive']
    created_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    model_response: Optional[str] = None
    delivered_response: Optional[str] = None
    evaluation: Optional[dict[str, Any]] = None
    error: Optional[str] = None
