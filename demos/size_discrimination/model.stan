// Which circle is bigger? The built-in weber_dots model, with a prior for sizes: people see much
// smaller differences in size than in number.
data {
  int<lower=0> N;                      // number of trials
  vector<lower=0>[N] blue;             // diameters
  vector<lower=0>[N] orange;
  array[N] int<lower=0, upper=1> y;    // 1 = correct
}
parameters {
  real<lower=0> w;                     // Weber fraction: lower is sharper
}
transformed parameters {
  vector[N] log_lik;                   // log probability of each response
  for (n in 1:N) {
    real z = abs(blue[n] - orange[n]) / (w * hypot(blue[n], orange[n]));
    // The chance of a correct response is Phi(z): lcdf is its logarithm, lccdf that of 1 - Phi(z).
    log_lik[n] = y[n] == 1 ? std_normal_lcdf(z |) : std_normal_lccdf(z |);
  }
}
model {
  w ~ lognormal(log(0.05), 0.7);
  target += sum(log_lik);
}
