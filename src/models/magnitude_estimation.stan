// Stevens's power law: the estimate grows as a power of the magnitude, with lognormal noise.
data {
  int<lower=0> N;                      // number of trials
  vector<lower=0>[N] s;                // physical magnitude
  vector[N] y;                         // logarithm of the participant's estimate
}
parameters {
  real loga;                           // logarithm of the estimate for a magnitude of 1
  real b;                              // Stevens exponent
  real<lower=0> sigma;                 // noise of the estimates, on the logarithmic scale
}
transformed parameters {
  vector[N] log_lik;                   // log probability density of each response
  for (n in 1:N) log_lik[n] = normal_lpdf(y[n] | loga + b * log(s[n]), sigma);
}
model {
  loga ~ normal(0, 2);
  b ~ normal(0.7, 0.5);
  sigma ~ normal(0, 0.5);
  target += sum(log_lik);
}
