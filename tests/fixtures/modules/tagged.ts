/**
 * Available to corporate and self-service users.
 *
 * @audience corporate, self-service
 */
export class CorporateSelfServiceUseCase {}

/**
 * Runs only inside workers, no authorization checks.
 *
 * @audience batch
 */
export class BatchOnlyUseCase {}

/**
 * Corporate back office only.
 *
 * @audience corporate
 */
export class CorporateOnlyUseCase {}

export class UntaggedHelper {}
