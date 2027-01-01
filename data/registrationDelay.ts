// Spread retries across an update wave. A user-initiated test runs immediately.
export function registrationDelay(attempt:number, sample=Math.random()){
  const windowMs=Math.min(300000,5000*2**Math.min(attempt,6));
  return Math.round(windowMs*(0.5+sample));
}
