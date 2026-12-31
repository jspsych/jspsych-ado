// Which of three lines is longest? A softmax over the evidence for each line plus position biases.
data {
  int<lower=0> N;                                // number of trials
  vector[N] delta;                               // how much longer the target line is, in thousandths
  array[N] int<lower=0, upper=2> target_index;   // which line is the target
  array[N] int<lower=0, upper=2> y;              // which line was chosen
}
parameters {
  real<lower=0> sensitivity;                     // to a line that is 2% longer
  real bias_b;
  real bias_c;
}
transformed parameters {
  vector[N] log_lik;                             // log probability of each choice
  for (n in 1:N) {
    vector[3] utility = [0, bias_b, bias_c]';
    utility[target_index[n] + 1] += sensitivity * delta[n] / 20;
    log_lik[n] = categorical_logit_lpmf(y[n] + 1 | utility);
  }
}
model {
  sensitivity ~ lognormal(0, 0.5);
  bias_b ~ normal(0, 0.5);
  bias_c ~ normal(0, 0.5);
  target += sum(log_lik);
}
