// Hyperbolic discounting: the value of a delayed reward falls as 1 / (1 + k * delay).
data {
  int<lower=0> N;                      // number of trials
  vector[N] t_ss;                      // delay to the smaller, sooner reward
  vector[N] t_ll;                      // delay to the larger, later reward
  vector[N] r_ss;                      // amount of the sooner reward
  vector[N] r_ll;                      // amount of the later reward
  array[N] int<lower=0, upper=1> y;    // 1 = chose the later reward
}
parameters {
  real<lower=0> k;                     // discount rate
  real<lower=0> tau;                   // choice consistency, per unit of money
}
transformed parameters {
  vector[N] log_lik;                   // log probability of each response
  for (n in 1:N) {
    real v_ss = r_ss[n] / (1 + k * t_ss[n]);
    real v_ll = r_ll[n] / (1 + k * t_ll[n]);
    log_lik[n] = bernoulli_logit_lpmf(y[n] | tau * (v_ll - v_ss));
  }
}
model {
  k ~ lognormal(-4, 2);
  tau ~ lognormal(-1, 1.5);            // suits amounts up to about 1000
  target += sum(log_lik);
}
generated quantities {
  real log_k = log(k);
}
