// Which color has more dots? Accuracy depends on the ratio of the two numbers and the Weber fraction w.
data {
  int<lower=0> N;                      // number of trials
  vector<lower=1>[N] n_blue;
  vector<lower=1>[N] n_yellow;
  array[N] int<lower=0, upper=1> y;    // 1 = correct
}
parameters {
  real<lower=0> w;                     // Weber fraction: lower is sharper
}
transformed parameters {
  vector[N] log_lik;                   // log probability of each response
  for (n in 1:N) {
    real z = abs(n_blue[n] - n_yellow[n]) / (w * hypot(n_blue[n], n_yellow[n]));
    // The chance of a correct response is Phi(z): lcdf is its logarithm, lccdf that of 1 - Phi(z).
    log_lik[n] = y[n] == 1 ? std_normal_lcdf(z |) : std_normal_lccdf(z |);
  }
}
model {
  w ~ lognormal(log(0.25), 0.5);
  target += sum(log_lik);
}
