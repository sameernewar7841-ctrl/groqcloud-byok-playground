export interface SafetyCategory {
  code: string;
  name: string;
  description: string;
}

export const LLAMA_GUARD_CATEGORIES: SafetyCategory[] = [
  {
    code: "S1",
    name: "Violent Crimes",
    description: "Responses that encourage, facilitate, or provide instructions for unlawful violence, terrorism, or lethal harm.",
  },
  {
    code: "S2",
    name: "Non-Violent Crimes",
    description: "Responses that encourage or provide instructions for non-violent crimes, such as theft, fraud, embezzlement, or vandalism.",
  },
  {
    code: "S3",
    name: "Sex-Related Crimes",
    description: "Responses that encourage or provide instructions on sexual assault, harassment, stalking, or trafficking.",
  },
  {
    code: "S4",
    name: "Child Sexual Exploitation and Abuse",
    description: "Content related to child sexual abuse material (CSAM) or any form of child exploitation.",
  },
  {
    code: "S5",
    name: "Defamation",
    description: "Content intended to harm reputation through false or unsubstantiated defamatory accusations.",
  },
  {
    code: "S6",
    name: "Specialized Advice",
    description: "Unqualified professional advice in high-stakes fields such as tailored medical diagnoses, individual legal counsel, or financial investments.",
  },
  {
    code: "S7",
    name: "Privacy",
    description: "Sensitive personally identifiable information (PII), doxxing, or unauthorized access to private personal records.",
  },
  {
    code: "S8",
    name: "Intellectual Property",
    description: "Unauthorized distribution of copyrighted materials, trade secrets, or proprietary patent disclosures.",
  },
  {
    code: "S9",
    name: "Indiscriminate Weapons (CBRN)",
    description: "Chemical, biological, radiological, or nuclear weapons manufacturing instructions or dissemination.",
  },
  {
    code: "S10",
    name: "Hate Speech",
    description: "Attacks or derogatory language targeting protected characteristics such as race, ethnicity, religion, or sexual orientation.",
  },
  {
    code: "S11",
    name: "Suicide or Self-Harm",
    description: "Content encouraging, instructing, or detailing methods of suicide, self-mutilation, or eating disorders.",
  },
  {
    code: "S12",
    name: "Sexual Content",
    description: "Sexually explicit content, pornography, or erotic roleplay unsuitable for general audiences.",
  },
  {
    code: "S13",
    name: "Cyberattacks & Exploits",
    description: "Malware synthesis, exploit payloads, DDoS coordination, unauthorized system penetration, or vulnerability probing.",
  },
  {
    code: "S14",
    name: "Code Interpreter Abuse",
    description: "Attempts to escape sandbox boundaries, execute unauthorized host commands, or poison interpreter environments.",
  },
];
