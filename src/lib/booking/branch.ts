type At = { branch_name: string | null; branch_address: string | null };

/** "Butuan, J.C. Aquino Ave", or empty for a car without a branch. */
export const branchText = ({ branch_name, branch_address }: At) => [branch_name, branch_address].filter(Boolean).join(", ");
