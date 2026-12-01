import type { SubjectId, SubjectSpec } from './types';

export const SUBJECT_SPECS: SubjectSpec[] = [
  {
    id: 'computer-science',
    title: 'Computer Science',
    shortTitle: 'Comp. Science',
    grade: 'Grade 11',
    board: 'FBISE (National Curriculum 2022-23)',
    publisher: 'National Book Foundation',
    accentColor: '#0284C7',
    description:
      'Computer systems, digital logic, software development lifecycle, Python programming, data & entrepreneurship.',
    chunks: [
      {
        filename: 'MinerU_11 Computer Science Book FBISE (Study++)__20261127173444.json',
        kind: 'json',
        label: 'Part 1 (Pages 1–200)',
      },
      {
        filename: 'MinerU_11 Computer Science Book FBISE (Study++)__20261127173450.json',
        kind: 'json',
        label: 'Part 2 (Pages 201–226)',
      },
    ],
  },
  {
    id: 'mathematics',
    title: 'Mathematics',
    shortTitle: 'Mathematics',
    grade: 'Grade 11',
    board: 'FBISE (National Curriculum 2022-23)',
    publisher: 'National Book Foundation',
    accentColor: '#4F46E5',
    description:
      'Complex numbers, matrices, vectors, sequences & series, permutations, mathematical induction, and trigonometry.',
    chunks: [
      {
        filename: 'MinerU_markdown_11_Mathematics_Book_FBISE_(Study++)_2126355937777266688.md',
        kind: 'markdown',
        label: 'Part 1 (Chapters 1–8.3, Markdown)',
      },
      {
        filename: 'MinerU_11 Mathematics Book FBISE (Study++)__20261127173504.json',
        kind: 'json',
        label: 'Part 2 (Chapter 8.4–End, 74 Pages)',
      },
    ],
  },
  {
    id: 'biology',
    title: 'Biology',
    shortTitle: 'Biology',
    grade: 'Grade 11',
    board: 'FBISE (National Curriculum 2022-23)',
    publisher: 'National Book Foundation',
    accentColor: '#059669',
    description:
      'Cell biology, biological molecules, enzymes, bioenergetics, biodiversity, prokaryotes, protists, fungi, and ecology.',
    chunks: [
      {
        filename: 'MinerU_v2-11-biology-2025-studyplusplus__20261127173324.json',
        kind: 'json',
        label: 'Part 1 (Pages 1–200)',
      },
      {
        filename: 'MinerU_v2-11-biology-2025-studyplusplus__20261127173338.json',
        kind: 'json',
        label: 'Part 2 (Pages 201–400)',
      },
      {
        filename: 'MinerU_v2-11-biology-2025-studyplusplus__20261127173346.json',
        kind: 'json',
        label: 'Part 3 (Pages 401–432)',
      },
    ],
  },
  {
    id: 'chemistry',
    title: 'Chemistry',
    shortTitle: 'Chemistry',
    grade: 'Grade 11',
    board: 'FBISE (National Curriculum 2022-23)',
    publisher: 'National Book Foundation',
    accentColor: '#D97706',
    description:
      'Stoichiometry, atomic structure, chemical bonding, thermodynamics, equilibrium, electrochemistry, and organic chemistry.',
    chunks: [
      {
        filename: 'MinerU_markdown_v2-11-chemistry-2025-studyplusplus_2126354017599725568.md',
        kind: 'markdown',
        label: 'Part 1 (Chapters 1–9.7, Markdown)',
      },
      {
        filename: 'MinerU_v2-11-chemistry-2025-studyplusplus__20261127173414.json',
        kind: 'json',
        label: 'Part 2 (Chapters 9.8–22.2, 200 Pages)',
      },
      {
        filename: 'MinerU_v2-11-chemistry-2025-studyplusplus__20261127173422.json',
        kind: 'json',
        label: 'Part 3 (Chapter 22.3–End, 18 Pages)',
      },
    ],
  },
  {
    id: 'english',
    title: 'English',
    shortTitle: 'English',
    grade: 'Grade 11',
    board: 'FBISE (National Curriculum 2022-23)',
    publisher: 'National Book Foundation',
    accentColor: '#0D9488',
    description:
      'Reading comprehension, literary prose & poetry, critical thinking, grammar, essay writing, and oral communication.',
    chunks: [
      {
        filename: 'MinerU_v2-11-english-2025__20261127173430.json',
        kind: 'json',
        label: 'Part 1 (Pages 1–200)',
      },
      {
        filename: 'MinerU_v2-11-english-2025__20261127173436.json',
        kind: 'json',
        label: 'Part 2 (Pages 201–220)',
      },
    ],
  },
  {
    id: 'physics',
    title: 'Physics',
    shortTitle: 'Physics',
    grade: 'Grade 11',
    board: 'FBISE (National Curriculum 2022-23)',
    publisher: 'National Book Foundation',
    accentColor: '#2563EB',
    description:
      'Measurements, vectors, kinematics, dynamics, work & energy, rotational motion, waves, optics, and electrostatics.',
    chunks: [
      {
        filename: 'MinerU_markdown_v3-11-physics-book-2025_2126354942884163584.md',
        kind: 'markdown',
        label: 'Part 1 (Chapters 1–11.2, Markdown)',
      },
      {
        filename: 'MinerU_v3-11-physics-book-2025__20261127173400.json',
        kind: 'json',
        label: 'Part 2 (Chapter 11.2–End, 92 Pages)',
      },
    ],
  },
];

export function getSubjectSpec(id: string): SubjectSpec | undefined {
  return SUBJECT_SPECS.find((s) => s.id === (id as SubjectId));
}
